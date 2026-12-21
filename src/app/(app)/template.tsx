/** Remonté à chaque navigation : animation d'entrée discrète des pages. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-[page-in_220ms_ease-out]">{children}</div>;
}
