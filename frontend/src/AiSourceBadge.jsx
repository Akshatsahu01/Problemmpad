import React from "react";
import { Cloud, Cpu, Info } from "lucide-react";

const sources = {
  on_device: [Cpu, "On-device AI", "Generated locally on your device."],
  in_cloud: [Cloud, "Cloud fallback", "Cloud AI generated this response."],
};

export default function AiSourceBadge({ source, compact = false }) {
  const [Icon, label, detail] = sources[source] || [Info, "Source unavailable", "Firebase did not report where this response was generated."];
  if (compact) return <span className="ai-source-badge" data-source={source} title={detail}><Icon size={13} aria-hidden="true" />{label}</span>;
  return <div className="ai-source-note">
    <span className="ai-source-badge" data-source={source}><Icon size={13} aria-hidden="true" />{label}</span>
    <small>{detail}</small>
  </div>;
}
