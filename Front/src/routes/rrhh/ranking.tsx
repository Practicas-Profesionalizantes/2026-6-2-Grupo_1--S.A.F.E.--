import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, RefreshCw, Trophy } from "lucide-react";
import { AppShell } from "@/components/safe/app-shell";
import { EstadoBadge, Panel, ScoreBar } from "@/components/safe/pieces";
import { Reveal } from "@/components/safe/reveal";
import { getStoredUser, listarPostulacionesAdmin, listarPostulantesAdmin, listarRanking, listarTodasAsignaciones } from "@/lib/api";
import type { EvaluacionAsignadaApi, PostulacionApi, PostulanteApi, RankingApi, Usuario } from "@/lib/api";

export const Route = createFileRoute("/rrhh/ranking")({
  head: () => ({
    meta: [
      { title: "Ranking de candidatos | SAFE RRHH" },
      { name: "description", content: "Ranking de postulantes segun score de CV, resultados de evaluaciones y compatibilidad con el puesto." },
    ],
  }),
  component: Ranking,
});

function score(value?: number) {
  return Math.max(0, Math.min(100, Number(value ?? 0)));
}

function Ranking() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [ranking, setRanking] = useState<RankingApi[]>([]);
  const [postulantes, setPostulantes] = useState<PostulanteApi[]>([]);
  const [postulaciones, setPostulaciones] = useState<PostulacionApi[]>([]);
  const [asignaciones, setAsignaciones] = useState<EvaluacionAsignadaApi[]>([]);
  const [postulanteSeleccionado, setPostulanteSeleccionado] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [puestoFiltro, setPuestoFiltro] = useState("TODOS");
  const [estadoFiltro, setEstadoFiltro] = useState("TODOS");

  async function cargarDatos() {
    setCargando(true);
    setMensaje("");
    try {
      const [rankingData, postulantesData, postulacionesData, asignacionesData] = await Promise.all([
        listarRanking(),
        listarPostulantesAdmin(),
        listarPostulacionesAdmin(),
        listarTodasAsignaciones(),
      ]);
      setRanking(rankingData);
      setPostulantes(postulantesData);
      setPostulaciones(postulacionesData);
      setAsignaciones(asignacionesData);
    } catch (err) {
      setMensaje(err instanceof Error ? err.message : "No se pudo cargar el ranking");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    setUsuario(getStoredUser());
    void cargarDatos();
  }, []);

  const filas = useMemo(
    () => ranking.map((item, index) => {
      const postulante = postulantes.find((p) => p.id === item.idPostulante);
      const postulacion = postulaciones.find((p) => p.idPostulante === item.idPostulante && p.idPuesto === item.idPuesto);
      return {
        ...item,
        posicion: ranking.slice(0, index).filter((r) => r.idPuesto === item.idPuesto).length + 1,
        nombre: postulante?.nombre ?? postulacion?.nombrePostulante ?? `Postulante ${item.idPostulante}`,
        email: postulante?.email ?? postulacion?.emailPostulante ?? "Sin email",
        puesto: postulacion?.nombrePuesto ?? "Sin puesto vinculado",
        estado: postulacion?.estado ?? "RANKEADO",
        scoreCv: postulacion?.scoreIa,
        evaluaciones: asignaciones.filter((evaluacion) => evaluacion.idPostulante === item.idPostulante && (evaluacion.idPuesto == null || evaluacion.idPuesto === item.idPuesto) && Number.isFinite(Number(evaluacion.puntajeTotal))),
      };
    }),
    [asignaciones, postulaciones, postulantes, ranking],
  );

  const filasConMetricas = useMemo(() => filas.map((item) => {
    const evaluacionesFinalizadas = item.evaluaciones.filter((evaluacion) => {
      const maximo = Number(evaluacion.puntajeMaxResultado ?? evaluacion.puntajeMax ?? 0);
      return maximo > 0 && Number.isFinite(Number(evaluacion.puntajeTotal));
    });
    const evaluacionPromedio = evaluacionesFinalizadas.length
      ? Math.round(evaluacionesFinalizadas.reduce((total, evaluacion) => {
        const maximo = Number(evaluacion.puntajeMaxResultado ?? evaluacion.puntajeMax ?? 100);
        return total + (Number(evaluacion.puntajeTotal) / maximo) * 100;
      }, 0) / evaluacionesFinalizadas.length)
      : 0;
    return { ...item, evaluacionPromedio, evaluacionesFinalizadas };
  }), [filas]);

  const puestos = useMemo(() => Array.from(new Set(filasConMetricas.map((item) => item.puesto))).sort(), [filasConMetricas]);
  const estados = useMemo(() => Array.from(new Set(filasConMetricas.map((item) => item.estado))).sort(), [filasConMetricas]);
  const filasVisibles = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    return filasConMetricas.filter((item) => {
      const coincideTexto = !termino || item.nombre.toLowerCase().includes(termino) || item.email.toLowerCase().includes(termino);
      const coincidePuesto = puestoFiltro === "TODOS" || item.puesto === puestoFiltro;
      const coincideEstado = estadoFiltro === "TODOS" || item.estado === estadoFiltro;
      return coincideTexto && coincidePuesto && coincideEstado;
    });
  }, [busqueda, estadoFiltro, filasConMetricas, puestoFiltro]);
  const seleccionado = filasVisibles.find((item) => `${item.idPuesto}-${item.idPostulante}` === postulanteSeleccionado) ?? filasVisibles[0];

  const promedioGeneral = filas.length
    ? Math.round(filas.reduce((total, item) => total + score(item.promedioFinal), 0) / filas.length)
    : 0;

  return (
    <AppShell titulo="Ranking de candidatos" subtitulo="Ranking calculado automaticamente con CV y evaluaciones" usuario={usuario?.nombre ?? "RRHH"} rol="RRHH">
      {mensaje ? <div className="mb-5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">{mensaje}</div> : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <Reveal className="xl:col-span-2">
          <Panel titulo="Posiciones" accion={<button onClick={() => void cargarDatos()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"><RefreshCw className="size-4" /> Actualizar</button>}>
            {cargando ? <p className="text-sm text-muted-foreground">Cargando ranking...</p> : filas.length ? (
              <>
                <div className="mb-5 grid gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(180px,1fr)_minmax(180px,1fr)]">
                  <input value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Buscar por nombre o email" className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary" />
                  <select value={puestoFiltro} onChange={(event) => setPuestoFiltro(event.target.value)} className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-primary"><option value="TODOS">Todos los puestos</option>{puestos.map((puesto) => <option key={puesto} value={puesto}>{puesto}</option>)}</select>
                  <select value={estadoFiltro} onChange={(event) => setEstadoFiltro(event.target.value)} className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-primary"><option value="TODOS">Todos los estados</option>{estados.map((estado) => <option key={estado} value={estado}>{estado.replaceAll("_", " ")}</option>)}</select>
                </div>
              <ul className="space-y-3">
                {filasVisibles.map((item) => <li key={`${item.idPuesto}-${item.idPostulante}`} onClick={() => setPostulanteSeleccionado(`${item.idPuesto}-${item.idPostulante}`)} aria-pressed={seleccionado?.idPuesto === item.idPuesto && seleccionado?.idPostulante === item.idPostulante} className={`lift flex cursor-pointer flex-wrap items-center gap-4 rounded-xl border p-4 transition-colors ${seleccionado?.idPuesto === item.idPuesto && seleccionado?.idPostulante === item.idPostulante ? "border-primary/70 bg-primary/10" : "border-border bg-surface-2/45 hover:border-primary/40"}`}>
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl font-display font-semibold ${item.posicion === 1 ? "bg-[image:var(--gradient-primary)] text-primary-foreground glow-shadow" : "border border-border bg-surface text-muted-foreground"}`}>{item.posicion}</span>
                  <div className="min-w-44 flex-1"><p className="font-medium">{item.nombre}</p><p className="text-sm text-muted-foreground">{item.email}</p><p className="mt-1 text-xs text-muted-foreground">{item.puesto}</p></div>
                  <div className="text-sm"><p className="text-muted-foreground">Score CV</p><ScoreBar value={score(item.scoreCv)} /></div>
                  <div><p className="mb-1 text-xs text-muted-foreground">Estado</p><EstadoBadge estado={item.estado} /></div>
                  <div className="text-right"><p className="text-xs text-muted-foreground">Puntaje final</p><p className="font-display text-2xl font-semibold gradient-text">{score(item.promedioFinal)}</p></div>
                </li>)}
              </ul>
              {!filasVisibles.length ? <p className="rounded-xl border border-border bg-surface-2/45 p-4 text-sm text-muted-foreground">No hay postulantes que coincidan con los filtros seleccionados.</p> : null}
              </>
            ) : <p className="rounded-xl border border-border bg-surface-2/45 p-4 text-sm text-muted-foreground">Todavia no hay candidatos que cumplan las condiciones para ingresar al ranking.</p>}
          </Panel>
        </Reveal>

        <Reveal delay={100}>
          <Panel titulo="Resumen" className="h-full">
            <div className="grid gap-3 text-sm">
              <div className="rounded-xl border border-border bg-surface-2/45 p-4"><p className="text-muted-foreground">Candidatos rankeados</p><p className="mt-1 font-display text-3xl font-semibold gradient-text">{filas.length}</p></div>
              <div className="rounded-xl border border-border bg-surface-2/45 p-4"><p className="text-muted-foreground">Promedio general</p><p className="mt-1 font-display text-3xl font-semibold gradient-text">{promedioGeneral}</p></div>
            </div>
            <ul className="mt-6 space-y-3 text-sm text-muted-foreground">{["40% score del CV", "60% promedio de evaluaciones", "Calculo independiente por puesto"].map((criterio) => <li key={criterio} className="flex items-start gap-2"><Trophy className="mt-0.5 size-4 shrink-0 text-primary" />{criterio}</li>)}</ul>
          </Panel>
        </Reveal>
      </div>

      <Reveal delay={120} className="mt-6">
        <Panel titulo={seleccionado ? `Detalle de ${seleccionado.nombre}` : "Detalle del postulante"} accion={<BarChart3 className="size-5 text-primary" aria-hidden="true" />}>
          {seleccionado ? (
            <div className="grid gap-8 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
              <div>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div><p className="text-sm text-muted-foreground">Puesto: {seleccionado.puesto}</p><p className="mt-1 text-sm text-muted-foreground">{seleccionado.email}</p></div>
                  <EstadoBadge estado={seleccionado.estado} />
                </div>
                <div className="space-y-6 rounded-2xl border border-border bg-surface-2/45 p-5 sm:p-6">
                  {[{ etiqueta: "Score del CV", valor: score(seleccionado.scoreCv), color: "bg-primary" }, { etiqueta: "Promedio de evaluaciones", valor: seleccionado.evaluacionPromedio, color: "bg-success" }, { etiqueta: "Puntaje final", valor: score(seleccionado.promedioFinal), color: "bg-[image:var(--gradient-primary)]" }].map((barra) => <div key={barra.etiqueta}>
                    <div className="mb-2 flex items-center justify-between gap-4"><span className="font-medium">{barra.etiqueta}</span><span className="font-display text-2xl font-semibold tabular-nums">{barra.valor}%</span></div>
                    <div className="h-5 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full transition-all duration-500 ${barra.color}`} style={{ width: `${barra.valor}%` }} /></div>
                  </div>)}
                </div>
              </div>
              <div className="grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <div className="rounded-xl border border-border bg-surface-2/45 p-4"><p className="text-sm text-muted-foreground">Posicion en el puesto</p><p className="mt-1 font-display text-3xl font-semibold gradient-text">#{seleccionado.posicion}</p></div>
                <div className="rounded-xl border border-border bg-surface-2/45 p-4"><p className="text-sm text-muted-foreground">Evaluaciones con resultado</p><p className="mt-1 font-display text-3xl font-semibold gradient-text">{seleccionado.evaluacionesFinalizadas.length}</p></div>
                <p className="text-xs leading-5 text-muted-foreground">Selecciona otro postulante en el ranking para comparar sus indicadores.</p>
              </div>
            </div>
          ) : <p className="text-sm text-muted-foreground">Selecciona un postulante del ranking para ver sus estadisticas.</p>}
        </Panel>
      </Reveal>
    </AppShell>
  );
}
