import PublicSchoolPage from "./public-school-page";

export default async function SchoolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PublicSchoolPage slug={slug} />;
}
