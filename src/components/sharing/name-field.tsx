"use client";

/** The name everyone in a shared room sees on what this person writes. */
export default function NameField({
  value,
  onChange,
}: {
  value: string;
  onChange: (name: string) => void;
}) {
  return (
    <label>
      Your name
      <input
        required
        maxLength={60}
        autoComplete="name"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="What your family calls you"
      />
    </label>
  );
}

/** A first suggestion, from the account the person signed in with. */
export const suggestedName = (
  user: { firstName: string | null; lastName: string | null } | null,
) => [user?.firstName, user?.lastName].filter(Boolean).join(" ").slice(0, 60);
