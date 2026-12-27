import { logo } from "@/frontend/data";

export default function Guide({ children }: { children: string }) {
  return <div className="guide"><img src={logo} alt="Lofi" /><p>{children}</p></div>;
}
