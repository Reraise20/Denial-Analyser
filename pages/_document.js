import { Html, Head, Main, NextScript } from "next/document";

// Every icon used in the app, in alphabetical order (Google requires that). An icon missing here shows as cut-off text.
const ICONS = ["add", "assignment", "bolt", "build", "calculate", "check_circle", "clinical_notes", "close", "content_copy", "error", "expand_more", "fact_check", "folder_open", "gavel", "graphic_eq", "help", "lightbulb", "link", "mic", "open_in_new", "pause_circle", "play_circle", "restart_alt", "schedule", "sell", "shield", "trending_up", "tune", "verified", "volume_off", "volume_up", "warning"];

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Spline+Sans+Mono:wght@500&family=Wix+Madefor+Display:wght@600;700&display=swap" />
        <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined&icon_names=${ICONS.join(",")}&display=block`} />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
