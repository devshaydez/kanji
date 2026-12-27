import LofiYeti from "./LofiYeti";

export default function Guide({ children }: { children: string }) {
  return (
    <div className="guide">
      <LofiYeti label="Lofi the Yeti" />
      <p>{children}</p>
    </div>
  );
}
