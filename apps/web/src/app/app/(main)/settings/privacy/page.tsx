import { PrivacyActions } from "@/components/settings-forms";

export default function PrivacySettingsPage() {
  return (
    <>
      <h1 className="serif text-5xl text-plum">Privacy</h1>
      <p className="mt-3 text-sm text-muted">
        Export is a JSON file of your profile, searches, bookings, and taste. Deletion removes that data from this server.
      </p>
      <div className="mt-6">
        <PrivacyActions />
      </div>
    </>
  );
}
