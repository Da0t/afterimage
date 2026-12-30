import "server-only";
import { AssemblyAI } from "assemblyai";
import { freeAccess } from "./free-access";
/** Adapter only. Caller must authorize workspace, approved audio and persist job IDs. */
function client() {
  return new AssemblyAI({
    apiKey: freeAccess("ASSEMBLYAI", "ASSEMBLYAI_API_KEY"),
  });
}
export async function submitApprovedAudio(audio: Uint8Array) {
  if (!audio.length || audio.length > 25 * 1024 * 1024)
    throw new Error("Audio must be between 1 byte and 25 MB");
  const api = client();
  const upload = await api.files.upload(audio);
  return await api.transcripts.submit({
    audio_url: upload,
    speech_models: ["universal-3-pro"],
  });
}
export async function readTranscript(id: string) {
  return await client().transcripts.get(id);
}
