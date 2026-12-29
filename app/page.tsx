import Closing from "@/components/Closing";
import Deal from "@/components/Deal";
import FreeBooks from "@/components/FreeBooks";
import Hero from "@/components/Hero";
import JudgePreview from "@/components/JudgePreview";
import Story from "@/components/Story";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  if ("judge" in params) return <JudgePreview />;
  return (<><Hero /><Story /><Deal /><FreeBooks /><Closing /></>);
}
