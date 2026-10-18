const test = require("node:test");
const assert = require("node:assert/strict");
const { buildPublicFacts, validateRequest } = require("../src/modules/listing/aiCompare.service");

test("requires a question and two or three unique valid listing IDs", () => {
  const firstId = "507f1f77bcf86cd799439011";
  const secondId = "507f1f77bcf86cd799439012";

  assert.deepEqual(validateRequest([firstId, secondId], "Compare the locations"), {
    ids: [firstId, secondId],
    question: "Compare the locations",
  });
  assert.throws(() => validateRequest([firstId], "Compare them"), /two or three properties/);
  assert.throws(() => validateRequest([firstId, firstId], "Compare them"), /different properties/);
  assert.throws(() => validateRequest([firstId, "invalid"], "Compare them"), /invalid/);
  assert.throws(() => validateRequest([firstId, secondId], " "), /Enter a question/);
  assert.throws(() => validateRequest([firstId, secondId], "x".repeat(501)), /500 characters/);
});

test("sends only selected public listing details and omits private pricing", () => {
  const facts = buildPublicFacts({
    title: "Greenview Apartment",
    location: "Chennai",
    propertyType: "Apartment",
    bedrooms: 2,
    size: "1200 sqft",
    description: "Bright apartment near the city centre",
    amenities: ["Parking", "Lift"],
    status: "Available",
    price: 9000000,
    commission: 2,
    latitude: 13.08,
    longitude: 80.27,
    likes: ["private-user-id"],
  });

  assert.deepEqual(facts, {
    title: "Greenview Apartment",
    location: "Chennai",
    propertyType: "Apartment",
    bedrooms: 2,
    size: "1200 sqft",
    description: "Bright apartment near the city centre",
    amenities: ["Parking", "Lift"],
    status: "Available",
  });
});
