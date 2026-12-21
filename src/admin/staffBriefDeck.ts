import PptxGenJS from "pptxgenjs";
import { DateTime } from "luxon";
import cover from "./brief-art/cover.jpeg";
import rightEmblem from "./brief-art/left.png";
import leftEmblem from "./brief-art/right.png";

export type BriefPeriod = {
  first: string;
  last: string;
  zone: string;
  events: {
    title: string;
    starts: string;
    ends: string;
    all_day: boolean;
    status: string;
  }[];
};

export async function downloadBrief(
  title: string,
  organization: string,
  period: BriefPeriod | null,
  sections: { heading: string; body: string }[],
) {
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  deck.title = title;
  deck.author = organization;
  deck.theme = { headFontFace: "Arial", bodyFontFace: "Arial" };
  deck.defineSlideMaster({
    title: "BRIEF",
    margin: [0.45, 0.4, 0.7, 0.4],
    background: { color: "FFFFFF" },
    objects: [
      { image: { path: leftEmblem, x: 0.12, y: 0.02, w: 0.99, h: 0.98 } },
      { image: { path: rightEmblem, x: 12.29, y: 0.02, w: 1.04, h: 0.97 } },
    ],
    slideNumber: {
      x: 12.1,
      y: 7.03,
      w: 0.8,
      h: 0.3,
      align: "right",
      fontSize: 12,
      color: "002060",
    },
  });
  const dates = period
    ? [period.first, ...(period.first === period.last ? [] : [period.last])]
        .map((d) => DateTime.fromISO(d).toFormat("d LLL yyyy"))
        .join(" – ")
    : "";
  const opening = deck.addSlide();
  if (cover === leftEmblem) {
    opening.addImage({ path: cover, x: 5.17, y: 1.15, w: 3, h: 3 });
  } else {
    opening.addImage({ path: cover, x: 0, y: 0, w: 13.333, h: 7.5 });
  }
  opening.addText(title, {
    x: 0,
    y: 5.42,
    w: 13.333,
    h: 1.03,
    align: "center",
    bold: true,
    fontSize: 38,
    color: "FFFFFF",
    fill: { color: "002060" },
    fit: "shrink",
    margin: 0.08,
  });
  opening.addText([organization, dates].filter(Boolean).join("   |   "), {
    x: 0,
    y: 6.45,
    w: 13.333,
    h: 0.62,
    align: "center",
    fontSize: 20,
    color: "FFFFFF",
    fill: { color: "002060" },
    fit: "shrink",
  });
  function contentSlide(heading: string) {
    const slide = deck.addSlide("BRIEF");
    slide.addText(heading, {
      x: 1.37,
      y: 0.07,
      w: 10.6,
      h: 0.78,
      align: "center",
      bold: true,
      color: "FFFF00",
      fill: { color: "002060" },
      fontSize: 30,
      fit: "shrink",
    });
    return slide;
  }
  if (period) {
    const slide = contentSlide("Commitments");
    slide.addText(dates + "   |   " + period.zone, {
      x: 0.4,
      y: 1.04,
      w: 12.5,
      h: 0.4,
      fontSize: 18,
      color: "002060",
    });
    if (!period.events.length)
      slide.addText("No commitments in this period.", {
        x: 0.5,
        y: 1.9,
        w: 12,
        h: 1,
        fontSize: 24,
      });
    else {
      const header = ["Date", "Time", "Commitment", "Status"].map((text) => ({
        text,
        options: { bold: true, color: "FFFFFF", fill: { color: "0070C0" } },
      }));
      const data = period.events.map((e) => {
        const from = DateTime.fromISO(e.starts, { zone: period.zone }),
          to = DateTime.fromISO(e.ends, { zone: period.zone });
        const last = e.all_day ? to.minus({ milliseconds: 1 }) : to;
        return [
          from.toFormat("dd LLL yyyy") +
            (from.hasSame(last, "day")
              ? ""
              : " – " + last.toFormat("dd LLL yyyy")),
          e.all_day
            ? "All day"
            : from.toFormat("HH:mm") + " – " + to.toFormat("HH:mm"),
          e.title,
          e.status,
        ].map((text) => ({ text }));
      });
      slide.addTable([header, ...data], {
        x: 0.4,
        y: 1.65,
        w: 12.5,
        colW: [2.55, 2.05, 6.15, 1.75],
        fontFace: "Arial",
        fontSize: 17,
        margin: 0.1,
        border: { type: "solid", color: "A8B9C7", pt: 0.6 },
        autoPage: true,
        autoPageRepeatHeader: true,
        autoPageSlideStartY: 1.65,
      });
      for (const continued of slide.newAutoPagedSlides)
        continued.addText("Commitments · " + dates, {
          x: 1.37,
          y: 0.07,
          w: 10.6,
          h: 0.78,
          align: "center",
          bold: true,
          color: "FFFF00",
          fill: { color: "002060" },
          fontSize: 28,
        });
    }
  }
  for (const section of sections) {
    const lines = section.body
      .split(/\r?\n/)
      .flatMap((line) => line.match(/.{1,84}(?:\s|$)|.{1,84}/gu) || [""]);
    for (let i = 0; i < lines.length; i += 10) {
      contentSlide(section.heading).addText(lines.slice(i, i + 10).join("\n"), {
        x: 0.65,
        y: 1.5,
        w: 12,
        h: 5.35,
        fontSize: 24,
        breakLine: false,
        valign: "top",
        fit: "shrink",
        color: "202020",
      });
    }
  }
  await deck.writeFile({
    fileName:
      "Staff brief" +
      (period ? " " + period.first + " to " + period.last : "") +
      ".pptx",
    compression: true,
  });
}
