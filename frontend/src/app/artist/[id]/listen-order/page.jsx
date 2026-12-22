import ListenOrder from './ListenOrder';

export const metadata = { title: 'Listen Order | GrooveEstrella' };

export default async function Page({ params }) {
  const { id } = await params;
  return <ListenOrder key={id} id={id} />;
}
