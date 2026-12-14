import { schoolMonths as months, schoolYear } from '../school-calendar';
import './calendar.css';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

export const metadata = { title: 'Calendario escolar 2027 | Escuela Julio Montt Salamanca' };

export default function CalendarioPage() {
  return <main className="calendar-page">
    {/* Encabezado de la página independiente de fechas y actividades. */}
    <header className="calendar-header"><div className="calendar-shell"><a className="calendar-brand" href={`${basePath}/`}><img src={`${basePath}/logo-jms.png`} alt="Escudo de la Escuela Julio Montt Salamanca"/><span><strong>Escuela Julio Montt Salamanca</strong><small>Preparado para la vida</small></span></a><a className="calendar-back" href={`${basePath}/`}>← Volver al inicio</a></div></header>

    <section className="calendar-hero"><div className="calendar-shell"><p>CALENDARIO ESCOLAR {schoolYear}</p><h1>Calendario escolar<br/><em>{schoolYear}.</em></h1><span>Régimen semestral 2027. Consulta los hitos y fechas organizados por mes.</span></div></section>

    {/* Filtro horizontal: cada mes lleva directamente a su sección en esta página. */}
    <nav className="month-filter" aria-label="Filtrar actividades por mes"><div className="calendar-shell">{months.map(month=><a href={`#${month.id}`} key={month.id}>{month.short}</a>)}</div></nav>

    {/* Secciones mensuales: hitos del régimen semestral por mes. */}
    <div className="calendar-shell calendar-months">{months.map(month=><section className="month-section" id={month.id} key={month.id}><div className="month-heading"><p>{month.short} · {schoolYear}</p><h2>{month.name}</h2><span>{month.activities.length} actividades</span></div><div className="activity-list">{month.activities.length === 0 && <p>Sin fechas programadas por el momento.</p>}{month.activities.map(activity=><article key={`${month.id}-${activity.day}-${activity.title}`}><time><strong>{activity.day}</strong><span>{month.short}</span></time><div><small>{activity.category}</small><h3>{activity.title}</h3><p>{activity.detail}</p></div></article>)}</div></section>)}</div>

    <footer className="calendar-footer"><div className="calendar-shell"><span>© {schoolYear} Escuela Julio Montt Salamanca</span><span>Pedro Prado 4375 · Macul, Santiago</span></div></footer>
  </main>;
}
