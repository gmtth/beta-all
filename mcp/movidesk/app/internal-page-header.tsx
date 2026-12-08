type InternalPageHeaderProps = {
  eyebrow: string;
  title: string;
  titleId?: string;
  description: string;
};

export default function InternalPageHeader({ eyebrow, title, titleId, description }: InternalPageHeaderProps) {
  return <header className="internal-page-header">
    <div className="internal-page-header-top">
      {/* Use a full navigation to restore ChatGPT identity headers on the access page. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className="internal-page-back-link" href="/"><span aria-hidden="true">←</span> Voltar ao acesso</a>
      <img className="internal-page-logo" src="/iris-wireframe.svg" alt="Logo da Íris" />
    </div>
    <div className="internal-page-header-copy">
      <p className="internal-page-eyebrow">{eyebrow}</p>
      <h1 id={titleId}>{title}</h1>
      <p className="internal-page-description">{description}</p>
    </div>
  </header>;
}
