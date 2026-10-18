const test = require("node:test");
const assert = require("node:assert/strict");
const { parseQuery, validateFilters } = require("../src/modules/listing/aiSearch.service");
const { buildFindAllQuery } = require("../src/modules/listing/listing.service");

test("validates supported AI search filters and rounds the budget", () => {
  assert.deepEqual(
    validateFilters({
      search: "Chennai",
      type: "Apartment",
      bedrooms: 2,
      amenities: ["Garden", "Parking"],
      size: "1500 sqft",
      maxPrice: 8000000.4,
      sort: "price_low",
      hasUnsupportedCriteria: false,
    }),
    {
      search: "Chennai",
      type: "Apartment",
      bedrooms: 2,
      amenities: ["Garden", "Parking"],
      size: "1500 sqft",
      maxPrice: 8000000,
      sort: "price_low",
      hasUnsupportedCriteria: false,
    },
  );
});

test("normalizes absent optional filters", () => {
  assert.deepEqual(
    validateFilters({
      search: null,
      type: null,
      bedrooms: null,
      amenities: [],
      size: null,
      maxPrice: null,
      sort: null,
      hasUnsupportedCriteria: true,
    }),
    {
      search: "",
      type: "",
      bedrooms: null,
      amenities: [],
      size: null,
      maxPrice: null,
      sort: "",
      hasUnsupportedCriteria: true,
    },
  );
});

test("rejects unsupported property types and invalid budgets", () => {
  const filters = {
    search: "Coimbatore",
    type: "Villa",
    bedrooms: null,
    amenities: [],
    size: null,
    maxPrice: 5000000,
    sort: null,
    hasUnsupportedCriteria: false,
  };

  assert.throws(() => validateFilters(filters), /unsupported property type/);
  assert.throws(
    () => validateFilters({ ...filters, type: null, maxPrice: -1 }),
    /invalid budget/,
  );
});

test("sends a bounded JSON-mode request to the configured Groq model", async (context) => {
  const previousApiKey = process.env.GROQ_API_KEY;
  const previousModel = process.env.GROQ_MODEL;
  const previousFetch = global.fetch;
  context.after(() => {
    if (previousApiKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousApiKey;
    if (previousModel === undefined) delete process.env.GROQ_MODEL;
    else process.env.GROQ_MODEL = previousModel;
    global.fetch = previousFetch;
  });

  process.env.GROQ_API_KEY = "test-key";
  delete process.env.GROQ_MODEL;
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              search: "Chennai",
              type: "Apartment",
              bedrooms: 2,
              amenities: ["Garden"],
              size: "1500 sqft",
              maxPrice: 8000000,
              sort: null,
              hasUnsupportedCriteria: false,
            }),
          },
        }],
      }),
    };
  };

  const filters = await parseQuery("2-bedroom apartment in Chennai under 80 lakh");
  const body = JSON.parse(request.options.body);

  assert.equal(request.url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(body.model, "openai/gpt-oss-20b");
  assert.equal(body.response_format.type, "json_object");
  assert.equal(body.reasoning_effort, "low");
  assert.equal(body.max_completion_tokens, 512);
  assert.match(body.messages[0].content, /these keys: search, type, bedrooms, amenities, size, maxPrice, sort, hasUnsupportedCriteria/);
  assert.equal(body.messages[1].content, "2-bedroom apartment in Chennai under 80 lakh");
  assert.equal(filters.search, "Chennai");
  assert.equal(filters.hasUnsupportedCriteria, false);
});

test("rejects unexpected filter keys even when Groq returns valid JSON", () => {
  assert.throws(
    () => validateFilters({
      search: "Chennai",
      type: "Apartment",
      bedrooms: null,
      amenities: [],
      size: null,
      maxPrice: null,
      sort: null,
      hasUnsupportedCriteria: false,
      unsupported: true,
    }),
    /unsupported search filters/,
  );
});

test("accepts BHK counts and rejects invalid bedroom counts", () => {
  const result = validateFilters({
    search: "Chennai",
    type: null,
    bedrooms: 2,
    amenities: [],
    size: null,
    maxPrice: null,
    sort: null,
    hasUnsupportedCriteria: false,
  });
  assert.equal(result.bedrooms, 2);
  assert.throws(
    () => validateFilters({
      search: "Chennai",
      type: null,
      bedrooms: 0,
      amenities: [],
      size: null,
      maxPrice: null,
      sort: null,
      hasUnsupportedCriteria: false,
    }),
    /invalid bedroom count/,
  );
});

test("BHK searches match only residential listings and retain location constraints", () => {
  const query = buildFindAllQuery({
    search: "Chennai",
    bedrooms: 2,
  });
  const [locationCondition, bedroomCondition] = query.$and;

  assert.deepEqual(query.propertyType, { $in: ["House", "Apartment"] });
  assert.deepEqual(locationCondition, {
    $or: [
      { location: { $regex: "Chennai", $options: "i" } },
      { title: { $regex: "Chennai", $options: "i" } },
    ],
  });
  assert.deepEqual(bedroomCondition.$or[0], { bedrooms: 2 });
  assert.equal(bedroomCondition.$or[1].title.test("Premium 2BHK Chennai"), true);
  assert.equal(bedroomCondition.$or[1].title.test("12BHK Chennai"), false);
});

test("AI searches require all listed amenities and match exact size units", () => {
  const query = buildFindAllQuery({
    search: "Chennai",
    amenities: ["Garden", "Parking"],
    size: "1500 sqft",
  });
  const [locationCondition, amenitiesCondition, sizeCondition] = query.$and;

  assert.deepEqual(locationCondition, {
    $or: [
      { location: { $regex: "Chennai", $options: "i" } },
      { title: { $regex: "Chennai", $options: "i" } },
    ],
  });
  assert.equal(amenitiesCondition.amenities.$all.length, 2);
  assert.equal(amenitiesCondition.amenities.$all[0].test("Garden"), true);
  assert.equal(amenitiesCondition.amenities.$all[1].test("Parking"), true);
  assert.equal(sizeCondition.size.test("1500 Sq Ft"), true);
  assert.equal(sizeCondition.size.test("1500 sqft"), true);
  assert.equal(sizeCondition.size.test("2500 Sq Ft"), false);
});

test("includes Groq's bounded error response in server diagnostics", async (context) => {
  const previousApiKey = process.env.GROQ_API_KEY;
  const previousFetch = global.fetch;
  const previousConsoleError = console.error;
  context.after(() => {
    if (previousApiKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousApiKey;
    global.fetch = previousFetch;
    console.error = previousConsoleError;
  });

  process.env.GROQ_API_KEY = "test-key";
  let loggedError;
  console.error = (...args) => { loggedError = args; };
  global.fetch = async () => ({
    ok: false,
    status: 400,
    text: async () => '{"error":{"message":"Invalid response format"}}',
  });

  await assert.rejects(parseQuery("apartment in Chennai"), {
    message: "AI search is temporarily unavailable. Please use the regular search filters.",
    status: 502,
  });
  assert.equal(loggedError[1], 400);
  assert.match(loggedError[2], /Invalid response format/);
});
