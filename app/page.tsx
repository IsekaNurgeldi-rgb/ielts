import { Home } from "@/components/home";
import { catalogue } from "@/lib/papers";
export default async function HomePage() { return <Home catalog={await catalogue()}/>; }
