import { PDFDocument } from "pdf-lib";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { MAX_REPORT_CANDIDATES } from "@/lib/ats/report";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Um PDF só com os currículos originais dos finalistas, sem alteração, na
 * ordem de classificação (?ids=a,b,c). Para anexar no Claude de uma vez.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await ctx.params;
  const ids = (new URL(req.url).searchParams.get("ids") ?? "")
    .split(",")
    .filter((x) => UUID_RE.test(x))
    .slice(0, MAX_REPORT_CANDIDATES);
  if (ids.length === 0) return new Response("Nenhum candidato escolhido.", { status: 400 });

  const supabase = getSupabaseAdminClient();
  const { data: apps } = await supabase
    .from("ats_applications")
    .select("id, resume_storage_path")
    .eq("job_posting_id", id)
    .in("id", ids);
  const pathById = new Map((apps ?? []).map((a) => [a.id as string, a.resume_storage_path as string | null]));

  const merged = await PDFDocument.create();
  for (const appId of ids) {
    const storagePath = pathById.get(appId);
    if (!storagePath) continue;
    try {
      const { data } = await supabase.storage.from("ats-resumes").download(storagePath);
      if (!data) continue;
      const cv = await PDFDocument.load(await data.arrayBuffer(), { ignoreEncryption: true });
      const pages = await merged.copyPages(cv, cv.getPageIndices());
      pages.forEach((p) => merged.addPage(p));
    } catch (err) {
      console.error("[ats] currículo não incluído no PDF dos finalistas", appId, err);
    }
  }
  if (merged.getPageCount() === 0) return new Response("Nenhum currículo encontrado.", { status: 404 });

  const bytes = await merged.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="Curriculos_finalistas.pdf"',
      "Cache-Control": "no-store",
    },
  });
}
