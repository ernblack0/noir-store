import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProduct, getProductComments } from "@/lib/data";
import ProductView from "@/components/ProductView";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) return { title: "محصول پیدا نشد" };
  return {
    title: product.name.fa,
    description: `${product.name.fa} از ${product.brand} — ${product.info.fa || "پوشاک مردانه NOIR"}`,
    openGraph: {
      title: `${product.name.fa} | NOIR`,
      description: product.info.fa || "پوشاک مردانه NOIR",
      images: product.image ? [product.image] : undefined,
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) notFound();
  const comments = await getProductComments(id);
  return <ProductView initialProduct={product} initialComments={comments} />;
}
