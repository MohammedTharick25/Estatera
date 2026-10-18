import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Scale, Sparkles, X } from "lucide-react";
import LoadingSpinner from "../components/LoadingSpinner";
import { t } from "@lingui/macro";
import { useLingui } from "@lingui/react";

const storageKey = "propertyComparison";

function renderInlineMarkdown(text) {
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*|_[^_]+_)/g;
  return text.split(pattern).filter(Boolean).map((part, index) => {
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) {
      return <strong key={index} className="font-bold">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={index} className="rounded bg-emerald-900/10 px-1.5 py-0.5 font-mono text-[0.9em] dark:bg-white/10">{part.slice(1, -1)}</code>;
    }
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

function splitTableRow(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const cells = splitTableRow(line);
  return line.includes("|") && cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function renderMarkdownAnswer(markdown) {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
      continue;
    }

    if (line.includes("|") && lines[index + 1] && isTableSeparator(lines[index + 1])) {
      const headers = splitTableRow(line);
      index += 2;
      const rows = [];
      while (index < lines.length && lines[index].trim().includes("|")) {
        rows.push(splitTableRow(lines[index]));
        index += 1;
      }
      blocks.push(
        <div key={`table-${index}`} className="my-4 overflow-x-auto rounded-xl border border-emerald-900/15 dark:border-emerald-100/15">
          <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
            <thead className="bg-emerald-900/10 dark:bg-white/10">
              <tr>{headers.map((cell, cellIndex) => <th key={cellIndex} className="px-4 py-3 font-bold">{renderInlineMarkdown(cell)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-t border-emerald-900/10 align-top dark:border-emerald-100/10">
                  {headers.map((_, cellIndex) => <td key={cellIndex} className="px-4 py-3">{renderInlineMarkdown(row[cellIndex] || "—")}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      blocks.push(<h3 key={`heading-${index}`} className="mb-2 mt-5 text-base font-black first:mt-0">{renderInlineMarkdown(heading[2])}</h3>);
      index += 1;
      continue;
    }

    const listItem = line.match(/^[-*+]\s+(.+)$/);
    const numberedItem = line.match(/^\d+[.)]\s+(.+)$/);
    if (listItem || numberedItem) {
      const isNumbered = Boolean(numberedItem);
      const items = [];
      while (index < lines.length) {
        const match = lines[index].trim().match(isNumbered ? /^\d+[.)]\s+(.+)$/ : /^[-*+]\s+(.+)$/);
        if (!match) break;
        items.push(match[1]);
        index += 1;
      }
      const List = isNumbered ? "ol" : "ul";
      blocks.push(
        <List key={`list-${index}`} className={`${isNumbered ? "list-decimal" : "list-disc"} my-3 space-y-1 pl-6`}>
          {items.map((item, itemIndex) => <li key={itemIndex} className="pl-1">{renderInlineMarkdown(item)}</li>)}
        </List>,
      );
      continue;
    }

    if (/^---+$/.test(line)) {
      blocks.push(<hr key={`rule-${index}`} className="my-4 border-emerald-900/15 dark:border-emerald-100/15" />);
      index += 1;
      continue;
    }

    const paragraph = [line];
    index += 1;
    while (index < lines.length && lines[index].trim() && !/^(#{1,6})\s+/.test(lines[index].trim()) && !/^[-*+]\s+/.test(lines[index].trim()) && !/^\d+[.)]\s+/.test(lines[index].trim()) && !/^---+$/.test(lines[index].trim()) && !(lines[index].includes("|") && lines[index + 1] && isTableSeparator(lines[index + 1]))) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push(<p key={`paragraph-${index}`} className="my-3 first:mt-0 last:mb-0">{renderInlineMarkdown(paragraph.join(" "))}</p>);
  }

  return <div className="space-y-1">{blocks}</div>;
}

export default function CompareProperties() {
  useLingui();
  const [properties, setProperties] = useState(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [aiError, setAiError] = useState("");
  const [askingAi, setAskingAi] = useState(false);

  const remove = (id) => {
    const ids = JSON.parse(localStorage.getItem(storageKey) || "[]").filter((item) => item !== id);
    localStorage.setItem(storageKey, JSON.stringify(ids));
    setProperties((items) => items.filter((item) => item._id !== id));
    setAnswer("");
    setAiError("");
  };

  useEffect(() => {
    axios.get(`${import.meta.env.VITE_API_URL}/api/listings`)
      .then(({ data }) => {
        const ids = JSON.parse(localStorage.getItem(storageKey) || "[]");
        setProperties(ids.map((id) => data.find((item) => item._id === id)).filter(Boolean));
      })
      .catch(() => setProperties([]));
  }, []);

  const askAssistant = async (event) => {
    event.preventDefault();
    if (properties.length < 2 || !question.trim() || askingAi) return;

    setAskingAi(true);
    setAiError("");
    setAnswer("");
    try {
      const { data } = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/listings/ai-compare`,
        {
          propertyIds: properties.map((property) => property._id),
          question: question.trim(),
        },
      );
      setAnswer(data.answer);
    } catch (error) {
      setAiError(error.response?.data?.error || t`AI comparison is temporarily unavailable. Please compare the property details below.`);
    } finally {
      setAskingAi(false);
    }
  };

  if (!properties) return <LoadingSpinner fullScreen message={t`Preparing your comparison…`} />;

  if (!properties.length) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center px-5" style={{ background: "var(--canvas)" }}>
        <div className="text-center">
          <Scale className="mx-auto text-emerald-800" size={36} />
          <h1 className="display-face mt-5 text-5xl font-bold">{t`Nothing to compare yet.`}</h1>
          <p className="mt-4 text-stone-500">{t`Add up to three properties from their details pages.`}</p>
          <Link to="/listings" className="luxury-button mt-7 inline-flex rounded-xl px-5 py-3 font-bold">{t`Explore properties`}</Link>
        </div>
      </main>
    );
  }

  const rows = [
    { label: t`Availability`, value: () => t`Contact us for private guidance` },
    { label: t`Location`, value: (item) => item.location || "—" },
    { label: t`Property type`, value: (item) => item.propertyType || "—" },
    { label: t`Bedrooms`, value: (item) => item.bedrooms ? `${item.bedrooms} BHK` : "—" },
    { label: t`Size`, value: (item) => item.size || "—" },
    { label: t`Status`, value: (item) => item.status || "—" },
    { label: t`Amenities`, value: (item) => item.amenities?.join(", ") || "—" },
  ];

  return (
    <main className="min-h-screen px-5 py-16" style={{ background: "var(--canvas)" }}>
      <div className="mx-auto max-w-[76rem]">
        <Link to="/listings" className="inline-flex items-center gap-2 text-sm font-bold text-stone-500">
          <ArrowLeft size={16} /> {t`Back to listings`}
        </Link>
        <div className="mt-10">
          <p className="editorial-label text-amber-700">{t`Your shortlist`}</p>
          <h1 className="display-face mt-3 text-6xl font-bold">{t`Compare properties.`}</h1>
          <p className="mt-4 text-stone-500">{t`Review the defining details side by side before arranging a visit.`}</p>
        </div>

        <div className="mt-10 overflow-x-auto">
          <div className="min-w-[720px] overflow-hidden rounded-[1.5rem] border border-stone-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="grid grid-cols-[180px_repeat(3,minmax(220px,1fr))] border-b border-stone-200 dark:border-slate-700">
              <div className="p-5 text-xs font-black uppercase tracking-widest text-stone-400">{t`Property`}</div>
              {properties.map((item) => (
                <div key={item._id} className="relative border-l border-stone-200 p-5 dark:border-slate-700">
                  <button onClick={() => remove(item._id)} aria-label={t`Remove property`} className="absolute right-3 top-3 rounded-full bg-white/90 p-1 text-stone-500 shadow">
                    <X size={15} />
                  </button>
                  <img src={item.images?.[0]} alt={item.title} className="h-32 w-full rounded-xl object-cover" />
                  <Link to={`/property/${item._id}`} className="mt-3 block font-black hover:text-emerald-800 dark:text-white">{item.title}</Link>
                </div>
              ))}
            </div>
            {rows.map((row) => (
              <div key={row.label} className="grid grid-cols-[180px_repeat(3,minmax(220px,1fr))] border-b border-stone-200 last:border-0 dark:border-slate-700">
                <div className="bg-stone-50 p-5 text-sm font-bold text-stone-500 dark:bg-slate-800">{row.label}</div>
                {properties.map((item) => (
                  <div key={item._id} className="border-l border-stone-200 p-5 text-sm leading-6 text-stone-700 dark:border-slate-700 dark:text-stone-300">
                    {row.value(item)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        {properties.length >= 2 && (
          <section className="mt-10 rounded-[1.5rem] border border-emerald-900/15 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900 md:p-8">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-emerald-100 p-3 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                <Sparkles size={20} />
              </span>
              <div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white">{t`Ask the AI comparison assistant`}</h2>
                <p className="mt-1 text-sm text-stone-500">{t`Answers are based only on details listed for these properties. Private prices are not shared.`}</p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {[
                t`What are the main differences?`,
                t`Which property has more amenities?`,
                t`Compare their locations and sizes.`,
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setQuestion(suggestion)}
                  className="rounded-full border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-600 transition hover:border-emerald-800 hover:text-emerald-900 dark:border-slate-700 dark:text-stone-300"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <form onSubmit={askAssistant} className="mt-4">
              <label htmlFor="compare-ai-question" className="sr-only">{t`Ask a question about the selected properties`}</label>
              <textarea
                id="compare-ai-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                maxLength={500}
                rows={3}
                placeholder={t`For example: Which property has more listed amenities?`}
                className="w-full resize-y rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm outline-none transition focus:border-emerald-800 focus:ring-2 focus:ring-emerald-800/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <div className="mt-3 flex items-center justify-between gap-4">
                <p className="text-xs text-stone-400">{t`AI can make mistakes. Verify important details with Estatera.`}</p>
                <button
                  type="submit"
                  disabled={askingAi || !question.trim()}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-950 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-700"
                >
                  <Sparkles size={16} />
                  {askingAi ? t`Comparing…` : t`Ask AI`}
                </button>
              </div>
            </form>

            {aiError && (
              <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
                {aiError}
              </p>
            )}
            {answer && (
              <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm leading-7 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
                <p className="mb-2 font-black">{t`AI comparison`}</p>
                {renderMarkdownAnswer(answer)}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
