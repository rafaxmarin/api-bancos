import './globals.css';

export const metadata = {
  title: 'Simulador Local — API Banco Mercantil',
  description: 'Simulador completo de la API de Portal de API Mercantil en Next.js con persistencia Appwrite',
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
