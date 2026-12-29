import LegalStrip from '../components/LegalStrip';

export default function FamiliesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <LegalStrip />
    </>
  );
}
