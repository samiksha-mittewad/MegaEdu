import { Skeleton } from "../../ui/states";

export default function LoadingWorkspace() {
  return <main className="site-width py-8"><Skeleton label="Loading workspace" rows={5}/></main>;
}
