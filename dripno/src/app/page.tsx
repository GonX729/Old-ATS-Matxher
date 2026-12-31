import { Film } from '@/components/film/Film';
import { Sheets } from '@/components/shop/Sheets';
import { Shop } from '@/components/shop/Shop';
import { Footer } from '@/components/ui/Footer';
import { Nav } from '@/components/ui/Nav';

export default function Page() {
  return (
    <>
      <Nav />
      <main>
        <Film />
        <Shop />
      </main>
      <Footer />
      <Sheets />
    </>
  );
}
