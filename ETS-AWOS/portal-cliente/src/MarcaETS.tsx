// la misma marca se usa en el acceso y en el panel para que el logo y el nombre salgan parejos
export default function MarcaETS() {
  return (
    <span className="ets-marca d-inline-flex align-items-center gap-2">
      <img src="/logo-ets.png" alt="" width="45" height="45" />
      <span>
        <strong>Expert Technical Support</strong>
        <small>Portal cliente</small>
      </span>
    </span>
  );
}
