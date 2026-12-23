// O logo oficial é opcional: basta colocar logo.svg (ou logo.png) em src/assets.
const [logo] = Object.values(
  import.meta.glob<string>('../assets/logo.{svg,png}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
);

export const Brand = () => (
  <span className="brand">
    {logo && <img src={logo} alt="" />}
    <svg className="brand-ring" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" pathLength="100" />
      <circle cx="12" cy="12" r="8.5" pathLength="100" strokeDasharray="72 28" />
    </svg>
    Test Hub
  </span>
);
