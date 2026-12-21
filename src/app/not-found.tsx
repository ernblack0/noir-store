import Link from "next/link";

export default function NotFound() {
  return (
    <main className="adm-notfound">
      <b>NOIR</b>
      <h1>صفحه پیدا نشد</h1>
      <p>صفحه‌ای که دنبال آن هستید وجود ندارد یا حذف شده است.</p>
      <Link href="/" className="buy">
        بازگشت به فروشگاه
      </Link>
    </main>
  );
}
