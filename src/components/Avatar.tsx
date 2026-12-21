import { type ReactNode, useState } from "react";

const Avatar = ({
  src,
  fallback,
  size,
  className,
  square,
}: {
  src?: string | null;
  fallback?: ReactNode;
  size: number;
  className: string;
  /** A thing's picture (a post's), not a person's: a rounded square. */
  square?: boolean;
}) => {
  // The source that failed: a new one (a stored copy after an expired link)
  // is tried afresh.
  const [failed, setFailed] = useState<string>();

  return (
    <div
      className={`${square ? "rounded-[22%]" : "rounded-full"} flex items-center justify-center font-bold uppercase ${className}`}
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
