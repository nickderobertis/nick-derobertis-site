import type { Course } from "@site/data-access-core";
import {
  buildCourseDetails,
  relatedSoftwareFor,
} from "@site/data-access-courses";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; these primitives still must be static component dependencies.
import { ActionLink, Card, Icon, isIconClass } from "@site/design-system";
import type { CSSProperties } from "react";
import { CourseDetails } from "./course-details";
import { logoMaskImage, universityLogo, universityLogoHeight } from "./logos";
import { RelatedSoftwareList } from "./related-software";

/**
 * One course as the live site's pane showed it: its title and code, what it
 * covers, when it was taught, how students rated it, where, its website, and
 * the topics it covers, then the software it is taught with. Every second pane is dark, and everything on it reads
 * in the on-dark tokens; the university's mark sits on its own light plate.
 */
export function CoursePane({
  course,
  dark,
}: {
  course: Course;
  dark: boolean;
}) {
  const titleId = `course-${course.id}`;
  const { hasDetails } = buildCourseDetails(course);
  const software = relatedSoftwareFor(course);
  const logo = universityLogo(course.university_id);
  return (
    <Card
      className={dark ? "course-card course-card-dark" : "course-card"}
      aria-labelledby={titleId}
    >
      <div className="course-summary">
        <div className="course-overview-copy">
          <h2 id={titleId}>{course.title}</h2>
          <p className="course-code">{course.id.replace("-", " ")}</p>
          {course.description ? (
            <p className="course-description">{course.description}</p>
          ) : null}
          {course.periods_taught?.length ? (
            <ul className="course-periods" aria-label="Periods taught">
              {course.periods_taught.map((period) => (
                <li key={period}>{period}</li>
              ))}
            </ul>
          ) : null}
          <dl className="course-facts">
            {course.evaluation_score != null ? (
              <div className="course-evaluation">
                <dt>Evaluations</dt>
                <dd>
                  <Icon
                    name="fas fa-tasks"
                    className="course-evaluation-icon"
                  />
                  <strong>{course.evaluation_score}</strong>
                  <span>/{course.evaluation_max_score ?? 5}</span>
                </dd>
              </div>
            ) : null}
            {course.university_name ? (
              <div className="course-university">
                <dt className="visually-hidden">University</dt>
                <dd className="course-university-name">
                  {logo ? (
                    <span className="course-university-plate">
                      {/* The university's own derivative, drawn as a mask in
                          the plate's one mark colour: its shape exactly as
                          recovered, painted solid like every other mark. */}
                      <span
                        className="course-university-logo"
                        role="img"
                        aria-label={`${course.university_name} logo`}
                        style={
                          // React types `style` without custom properties;
                          // the mask reads this one knob. The height is set
                          // here rather than in the stylesheet, so logos.ts
                          // is its one source.
                          {
                            "--mark-image": logoMaskImage(logo),
                            height: universityLogoHeight,
                            aspectRatio: `${logo.width} / ${logo.height}`,
                          } as CSSProperties
                        }
                      />
                    </span>
                  ) : null}
                  <span>{course.university_name}</span>
                </dd>
                {course.university_location ? (
                  <dd className="course-location">
                    {course.university_location}
                  </dd>
                ) : null}
              </div>
            ) : null}
          </dl>
          {course.website_url ? (
            <ActionLink className="course-action" href={course.website_url}>
              Website
            </ActionLink>
          ) : null}
        </div>
        {course.topics?.length ? (
          <section
            className="course-topics"
            aria-label={`${course.title} topics`}
          >
            <h3>Topics Covered</h3>
            <ul>
              {course.topics.map((topic, index) => {
                const topicId = `${titleId}-topic-${index}`;
                const iconClass = topic.logo_fa_icon_class_str;
                return (
                  <Card
                    as="li"
                    className="course-topic"
                    key={topic.title}
                    aria-labelledby={topicId}
                  >
                    <h4 id={topicId}>
                      {iconClass && isIconClass(iconClass) ? (
                        <Icon name={iconClass} />
                      ) : null}
                      {topic.title}
                    </h4>
                    {topic.children?.length ? (
                      <ol aria-label={`${topic.title} topics`}>
                        {topic.children.map((child) => (
                          <li key={child.title}>{child.title}</li>
                        ))}
                      </ol>
                    ) : null}
                  </Card>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>
      {software.length ? (
        <RelatedSoftwareList courseId={titleId} projects={software} />
      ) : null}
      {hasDetails ? (
        <details className="course-more" id={`${titleId}-details`}>
          <summary>Explore {course.title} details</summary>
          <CourseDetails course={course} />
        </details>
      ) : null}
    </Card>
  );
}
