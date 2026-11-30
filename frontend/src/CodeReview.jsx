import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import AiResultButton from "./AiResultButton.jsx";
import AiSourceBadge from "./AiSourceBadge.jsx";
import { BookOpen } from "lucide-react";
import { localFirstModel, cloudModel } from "./firebase.js";
import { generateReview } from "./ai/review.js";

export default function CodeReview({ problem, language, code, result, disabled }) {
  const dialog = useRef(null);
  const request = useRef(null);
  const [pending, setPending] = useState(false);
  const [review, setReview] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => () => request.current?.abort(), []);

  async function start() {
    if (request.current || !code.trim()) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setReview(null);
    setError("");
    try {
      const response = await generateReview({ localFirstModel, cloudModel }, { problem, language, code, result }, controller.signal);
      if (controller.signal.aborted) return;
      setReview({ ...response, code, result, viewed: false });
      console.info("[Firebase AI] Code review source:", response.source || "unavailable");
    } catch (failure) {
      if (!controller.signal.aborted) {
        console.error("[Firebase AI] Code review failed", failure);
        setError(`Review failed: ${failure.code || failure.name || "unknown error"}. See the browser Console for details.`);
      }
    } finally {
      if (!controller.signal.aborted) setPending(false);
      request.current = null;
    }
  }

  const current = review && review.code === code && review.result === result;
  return <>
    <AiResultButton ready={current} viewed={review?.viewed} icon={<BookOpen size={14} />}
      disabled={disabled || pending || !code.trim()}
      onClick={current ? () => { dialog.current.showModal(); setReview({ ...review, viewed: true }); } : start}>
      {pending ? "Reviewing code…" : current ? "View code review" : error ? "Retry AI code review" : "AI Code Review"}
    </AiResultButton>
    {error && <span role="alert" className="fail-text">{error}</span>}
    <dialog ref={dialog} className="correction-dialog" aria-label="AI code review">
      <header className="correction-heading"><BookOpen size={18} /><h3>AI code review</h3></header>
      <div className="correction-body correction-explanation">
        {review && <AiSourceBadge source={review.source} />}
        {review && <ReactMarkdown skipHtml disallowedElements={["img"]}>{review.markdown}</ReactMarkdown>}
      </div>
      <footer className="correction-footer"><button className="reset-code-btn" onClick={() => dialog.current.close()}>Close</button></footer>
    </dialog>
  </>;
}
