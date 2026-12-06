import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));

export function fixtureDeEjemplo() {
  const dir = mkdtempSync(join(tmpdir(), "sfcal-todoist-fixture-"));
  try {
    execFileSync(process.execPath, [resolve(AQUI, "../../../../datos-ejemplo/generar-fixture.mjs"), dir], { stdio: "ignore" });
    return {
      todoist: JSON.parse(readFileSync(join(dir, "todoist-fixture.json"), "utf8")),
      token: readFileSync(join(dir, "todoist.token"), "utf8").trim(),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const json = (res, estado, cuerpo) => {
  const texto = typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo);
  res.writeHead(estado, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(texto) });
  res.end(texto);
};

export async function crearServidorFalso(o) {
  const copia = (x) => JSON.parse(JSON.stringify(x));
  const datos = {
    projects: copia(o.fixture.projects), labels: copia(o.fixture.labels), sections: copia(o.fixture.sections),
    tasks: copia(o.fixture.tasks), doneToday: copia(o.fixture.doneToday),
  };
  const peticiones = [];
  let rechazo = null;
  let retencion = null;
  let corte = null;
  const aplicados = new Map();
  let siguiente = 1;

  const aplicarFecha = (t, c) => {
    if (c.due_datetime) t.due = { date: c.due_datetime };
    else if (c.due_date) t.due = { date: c.due_date };
  };
  const campos = (t, c) => {
    for (const k of ["content", "description", "labels", "priority", "project_id"]) if (c[k] !== undefined) t[k] = c[k];
    aplicarFecha(t, c);
  };
  const pagina = (lista, url, clave, tope) => {
    const limite = Math.min(Number(url.searchParams.get("limit") ?? tope), tope);
    const desde = url.searchParams.get("cursor") ? Number(Buffer.from(url.searchParams.get("cursor"), "base64").toString("utf8").replace("o:", "")) : 0;
    const resto = lista.slice(desde, desde + limite);
    const sig = desde + limite < lista.length ? Buffer.from(`o:${desde + limite}`).toString("base64") : null;
    return { [clave]: resto, next_cursor: sig };
  };

  const atender = (metodo, url, cuerpo, res) => {
    const ruta = url.pathname.replace(/^\/api\/v1\//, "");
    const buscar = (id, lista = datos.tasks) => lista.find((t) => t.id === id);
    if (metodo === "GET") {
      if (ruta === "tasks") return json(res, 200, pagina(datos.tasks, url, "results", 200));
      if (ruta === "projects") return json(res, 200, { results: datos.projects, next_cursor: null });
      if (ruta === "labels") return json(res, 200, { results: datos.labels, next_cursor: null });
      if (ruta === "sections") return json(res, 200, pagina(datos.sections, url, "results", 200));
      if (ruta === "tasks/completed/by_completion_date") return json(res, 200, { items: datos.doneToday });
      const una = /^tasks\/([^/]+)$/.exec(ruta);
      if (una) {
        const activa = buscar(decodeURIComponent(una[1]));
        const hecha = buscar(decodeURIComponent(una[1]), datos.doneToday);
        if (activa) return json(res, 200, { ...activa, checked: false });
        if (hecha) return json(res, 200, { ...hecha, checked: true });
      }
      return json(res, 404, { error: "no existe" });
    }
    if (metodo !== "POST") return json(res, 405, { error: "método no permitido" });
    if (ruta === "tasks") {
      if (typeof cuerpo?.content !== "string") return json(res, 400, { error: "content requerido" });
      const t = { id: `n${siguiente++}`, content: "", description: "", labels: [], project_id: "p-inbox", section_id: null, due: null, priority: 1, duration: null };
      campos(t, cuerpo);
      datos.tasks.push(t);
      return json(res, 200, t);
    }
    if (ruta === "sections") {
      const s = { id: `s-n${siguiente++}`, name: cuerpo.name, project_id: cuerpo.project_id };
      datos.sections.push(s);
      return json(res, 200, s);
    }
    if (ruta === "sync") {
      const sync_status = {};
      const temp_id_mapping = {};
      const noExiste = { error_tag: "NOT_FOUND", error_code: 22, error: "Item not found", http_code: 404 };
      for (const c of cuerpo?.commands ?? []) {
        if (aplicados.has(c.uuid)) {
          sync_status[c.uuid] = "ok";
          Object.assign(temp_id_mapping, aplicados.get(c.uuid));
          continue;
        }
        let estado = "ok";
        let mapa = {};
        if (c.type === "item_delete") {
          const existe = datos.tasks.some((t) => t.id === c.args.id);
          datos.tasks = datos.tasks.filter((t) => t.id !== c.args.id);
          if (!existe) estado = noExiste;
        } else if (c.type === "item_add") {
          if (typeof c.args?.content !== "string") estado = { error_tag: "ARGUMENT_MISSING", error_code: 19, error: "Required argument is missing", http_code: 400 };
          else {
            const t = { id: `n${siguiente++}`, content: "", description: "", labels: [], project_id: "p-inbox", section_id: null, due: null, priority: 1, duration: null };
            for (const k of ["content", "description", "labels", "priority", "project_id", "due", "duration"]) if (c.args[k] !== undefined) t[k] = c.args[k];
            datos.tasks.push(t);
            if (c.temp_id) mapa = { [c.temp_id]: t.id };
          }
        } else if (c.type === "item_close") {
          const t = buscar(c.args?.id);
          if (!t) estado = noExiste;
          else {
            datos.tasks = datos.tasks.filter((x) => x.id !== t.id);
            datos.doneToday.unshift({ ...t, completed_at: "2026-12-09T15:30:00.000000Z" });
          }
        } else if (c.type === "item_uncomplete") {
          const t = buscar(c.args?.id, datos.doneToday);
          if (t) {
            datos.doneToday = datos.doneToday.filter((x) => x.id !== t.id);
            delete t.completed_at;
            datos.tasks.push(t);
          } else if (!buscar(c.args?.id)) estado = noExiste;
        } else continue;
        sync_status[c.uuid] = estado;
        Object.assign(temp_id_mapping, mapa);
        if (estado === "ok") aplicados.set(c.uuid, mapa);
      }
      return json(res, 200, { sync_status, temp_id_mapping });
    }
    let m = /^tasks\/([^/]+)\/(close|reopen|move)$/.exec(ruta);
    if (m) {
      const [, id, accion] = m;
      if (accion === "close") {
        const t = buscar(id);
        if (!t) return json(res, 404, { error: "tarea no encontrada" });
        datos.tasks = datos.tasks.filter((x) => x.id !== id);
        datos.doneToday.unshift({ ...t, completed_at: "2026-12-09T15:30:00.000000Z" });
        return json(res, 200, {});
      }
      if (accion === "reopen") {
        const t = buscar(id, datos.doneToday);
        if (!t) return json(res, 404, { error: "tarea no encontrada" });
        datos.doneToday = datos.doneToday.filter((x) => x.id !== id);
        delete t.completed_at;
        datos.tasks.push(t);
        return json(res, 200, {});
      }
      const t = buscar(id);
      if (!t) return json(res, 404, { error: "tarea no encontrada" });
      const llaves = ["section_id", "project_id"].filter((k) => cuerpo?.[k] !== undefined);
      if (llaves.length !== 1) return json(res, 400, { error: "exactamente uno de section_id o project_id" });
      if (llaves[0] === "section_id") t.section_id = cuerpo.section_id;
      else { t.project_id = cuerpo.project_id; t.section_id = null; }
      return json(res, 200, {});
    }
    m = /^tasks\/([^/]+)$/.exec(ruta);
    if (m) {
      const t = buscar(m[1]);
      if (!t) return json(res, 404, { error: "tarea no encontrada" });
      campos(t, cuerpo);
      return json(res, 200, t);
    }
    return json(res, 404, { error: "no existe" });
  };

  const servidor = createServer((req, res) => {
    const trozos = [];
    req.on("data", (t) => trozos.push(t));
    req.on("end", async () => {
      const url = new URL(req.url, "http://127.0.0.1");
      const crudo = Buffer.concat(trozos).toString("utf8");
      let cuerpo;
      try { cuerpo = crudo ? JSON.parse(crudo) : undefined; } catch { cuerpo = crudo; }
      const p = {
        metodo: req.method, ruta: url.pathname.replace(/^\/api\/v1\//, "") + url.search, cuerpo,
        autorizacion: req.headers.authorization ?? null, contentType: req.headers["content-type"] ?? null,
      };
      peticiones.push(p);
      if (o.token && req.headers.authorization !== `Bearer ${o.token}`) return json(res, 401, { error: "token no válido" });
      await retencion?.(p);
      const r = rechazo?.(p);
      if (r) return json(res, r.estado, r.cuerpo);
      if (corte?.(p)) {
        try { atender(req.method, url, cuerpo, { writeHead() {}, end() {} }); } catch { }
        return req.socket.destroy();
      }
      try { atender(req.method, url, cuerpo, res); } catch (e) { json(res, 500, { error: String(e) }); }
    });
  });
  await new Promise((ok, fallo) => { servidor.once("error", fallo); servidor.listen(o.puerto ?? 0, "127.0.0.1", ok); });
  const puerto = servidor.address().port;
  let cerrado = false;

  return {
    puerto,
    url: `http://127.0.0.1:${puerto}`,
    base: `http://127.0.0.1:${puerto}/api/v1/`,
    peticiones,
    datos,
    rechazar(fn) { rechazo = fn; },
    retener(fn) { retencion = fn; },
    cortar(fn) { corte = fn; },
    async cerrar() {
      if (cerrado) return;
      cerrado = true;
      servidor.closeAllConnections?.();
      await new Promise((ok) => servidor.close(ok));
    },
  };
}
