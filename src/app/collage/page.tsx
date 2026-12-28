"use client";
import { useStore } from "@/lib/collage/store";
import SetupScreen from "@/components/collage/SetupScreen";
import Editor from "@/components/collage/Editor";

export default function CollagePage() {
  const hasProject = useStore((s) => !!s.project);
  return hasProject ? <Editor /> : <SetupScreen />;
}
