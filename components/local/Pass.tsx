import { useLang } from "@/lib/i18n";
export default function Pass({ name, ready, exit }: { name: string; ready: () => void; exit: string }) {
  const { t } = useLang();
  return (
    <main className="container center" style={{ maxWidth: 440, paddingTop: "15dvh" }}>
      <section className="card local-actions">
        <b>📱 Local Multi</b>
        <h2>
          {t("Tendez le téléphone à", "Pass the phone to")}
          <br />
          {name}
        </h2>
        <p>{t("Les autres joueurs détournent le regard.", "Everyone else, look away.")}</p>
        <button className="btn" onClick={ready}>
          {t("Validez pour faire votre tour", "Confirm to take your turn")}
        </button>
        <a href={exit}>{t("Quitter", "Leave")}</a>
      </section>
    </main>
  );
}
