import { envSupabase } from "./supabase.ts";

/** `globalSetup` dos testes de integração: falha cedo se o env do Supabase local faltar. */
export default function preparar(): void {
  envSupabase();
}
