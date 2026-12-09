import { useLocale } from './locale'
export function UrgentHelpButton({ onClick, id }: { onClick: () => void; id?: string }) {
  const { t } = useLocale()
  return (
    <button id={id} className="button button-secondary" type="button" aria-haspopup="dialog" onClick={(event) => {
      event.currentTarget.focus()
      onClick()
    }}>{t("Get urgent help")}
    </button>
  )
}
