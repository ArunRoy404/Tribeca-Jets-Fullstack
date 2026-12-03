import { fboLines } from "@/lib/fbo";
export default function FboBlock({ label, fbo }) {
  return (
    <div className="flex flex-col gap-1 text-sm min-w-0 break-words">
      <span className="font-semibold">{label}</span>
      {fboLines(fbo).map((line, index) => (
        <span key={index}>{line}</span>
      ))}
    </div>
  );
}
