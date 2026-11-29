// The courses journey's own comparison of a course's rendered Topics Covered
// cards against the CV data; only `/courses` renders topics, so it lives here.

/** One topic card as a page rendered it: its heading and its numbered children. */
export interface RenderedTopic {
  title: string;
  children: readonly string[];
}

/** One topic as the CV data holds it. */
export interface ExpectedTopic {
  title: string;
  children?: readonly { title: string }[];
}

/**
 * Each way a course's rendered topic cards differ from its data: a card
 * missing, extra or out of order, or a child topic missing, extra or out of
 * order under its card.
 */
export function topicMismatches(
  course: string,
  rendered: readonly RenderedTopic[],
  expected: readonly ExpectedTopic[],
): string[] {
  const titles = (topics: readonly { title: string }[]) =>
    topics.map(({ title }) => title);
  const want = titles(expected);
  const got = titles(rendered);
  if (JSON.stringify(want) !== JSON.stringify(got))
    return [
      `${course}: renders the topic cards ${JSON.stringify(got)}, not the data's ${JSON.stringify(want)}`,
    ];
  return expected.flatMap((topic, index) => {
    const wantChildren = titles(topic.children ?? []);
    const gotChildren = rendered[index]?.children ?? [];
    return JSON.stringify(wantChildren) === JSON.stringify(gotChildren)
      ? []
      : [
          `${course}: the "${topic.title}" card lists ${JSON.stringify(gotChildren)}, not the data's ${JSON.stringify(wantChildren)}`,
        ];
  });
}
