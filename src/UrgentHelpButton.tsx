export function UrgentHelpButton({ onClick, id }: { onClick: () => void; id?: string }) {
  return (
    <button id={id} className="button button-secondary" type="button" aria-haspopup="dialog" onClick={(event) => {
      event.currentTarget.focus()
      onClick()
    }}>
      Get urgent help
    </button>
  )
}
