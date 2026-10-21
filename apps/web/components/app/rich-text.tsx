import { Fragment } from "react";

/** Fills `{name}` markers in a catalog sentence with elements (links), so word order stays the translator's. */
export function RichText({ text, parts }: { text: string; parts: Record<string, React.ReactNode> }) {
  return (
    <>
      {text.split(/(\{\w+\})/).map((piece, i) => {
        const name = /^\{(\w+)\}$/.exec(piece)?.[1];
        return <Fragment key={i}>{name && name in parts ? parts[name] : piece}</Fragment>;
      })}
    </>
  );
}
