interface ToastProps {
  message: string | null;
}

export default function Toast({ message }: ToastProps) {
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      <div className="pasito-card badge-pop px-5 py-3 text-sm font-extrabold">{message}</div>
    </div>
  );
}
