import React from "react";
import { Sparkles } from "lucide-react";

export default function AiResultButton({ ready, viewed, icon, children, ...props }) {
  const unread = ready && !viewed;
  return (
    <button type="button" className="reset-code-btn ai-result-button"
      data-ready={ready || undefined} data-unread={unread || undefined} {...props}>
      {unread ? <Sparkles className="ai-result-stars" size={14} aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}
