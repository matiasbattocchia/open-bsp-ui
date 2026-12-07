import { type ReactNode, useState } from "react";

const Avatar = ({
  src,
  fallback,
  size,
  className,
}: {
  src?: string | null;
  fallback?: ReactNode;
  size: number;
  className: string;
}) => {
  // The source that failed: a new one (a stored copy after an expired link)
  // is tried afresh.
  const [failed, setFailed] = useState<string>();

  return (
    <div
      className={`rounded-full flex items-center justify-center font-bold uppercase ${className}`}
      style={{ width: size, height: size, overflow: "hidden" }}
    >
      {src && src !== failed ? (
        <img
          src={src}
          className="w-full h-full object-cover"
          onError={() => setFailed(src)}
          alt="Avatar"
        />
      ) : (
        fallback
      )}
    </div>
  );
};

export default Avatar;
