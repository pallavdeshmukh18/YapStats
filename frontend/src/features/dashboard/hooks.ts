import { useAppStore } from "../../app/store";
export function useReport() {
  return useAppStore((s) => s.report)!;
}
export function useAliases() {
  return useAppStore((s) => s.participantDisplay);
}
