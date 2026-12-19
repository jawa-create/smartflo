import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
export const dynamic="force-dynamic";
export async function GET(_request:Request,{params}:{params:Promise<{key:string}>}) {
  if(!await getSession()) return new Response("Not signed in",{status:401});
  const {key}=await params;
  if(!["home-original","office-original"].includes(key)) return new Response("Not found",{status:404});
  const archive=await prisma.reportArchive.findUnique({where:{key}});
  if(!archive?.content) return new Response("Not found",{status:404});
  return new Response(new Uint8Array(archive.content),{headers:{"Content-Type":archive.mimeType,"Cache-Control":"private, no-store","Content-Disposition":`inline; filename="${archive.filename}"`}});
}
