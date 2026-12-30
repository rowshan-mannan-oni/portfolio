import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { SectionEditor } from "@/components/admin/section-editor";
import { SortableList } from "@/components/admin/sortable-list";
import { reorderSections, saveSection } from "@/lib/admin/actions/settings";
import { adminDb } from "@/lib/admin/page-data";
import { getHomeContent, getSections, getSiteSettings, sectionHasContent } from "@/lib/data/public";

export const metadata: Metadata = { title: "Sections" };

export default async function SectionsPage() {
  await adminDb();
  // Read through the public layer: this shows exactly what visitors get.
  const [sections, settings, content] = await Promise.all([getSections(), getSiteSettings(), getHomeContent()]);

  return (
    <>
      <PageHeader
        title="Sections"
        description="Show, hide and rename homepage sections, or drag them into a new order. A visible section with no visible content is skipped automatically."
      />
      <SortableList
        className="space-y-3"
        reorder={reorderSections}
        items={sections.map((section) => ({
          id: section.key,
          className: "rounded-[14px]",
          content: (
            <SectionEditor
              section={section}
              save={saveSection.bind(null, section.key)}
              hasContent={sectionHasContent(section.key, settings, content)}
            />
          ),
        }))}
      />
    </>
  );
}
