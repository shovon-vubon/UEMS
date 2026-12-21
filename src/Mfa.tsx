import { useEffect, useState } from "react";
import { db } from "./data";
import { brand } from "./brand";
import { Field } from "./common";
export default function Mfa({
  challenge = false,
  done,
}: {
  challenge?: boolean;
  done: () => void;
}) {
  const [id, setId] = useState(""),
    [qr, setQr] = useState(""),
    [code, setCode] = useState(""),
    [error, err] = useState(""),
    [enabled, setEnabled] = useState(false);
  useEffect(() => {
    void db.auth.mfa.listFactors().then(({ data }) => {
      const factor = data?.totp[0];
      if (factor) {
        setId(factor.id);
        setEnabled(true);
      }
    });
  }, []);
  async function enroll() {
    const { data, error } = await db.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: brand.shortName + " " + new Date().toISOString(),
    });
    if (error) return err(error.message);
    setId(data.id);
    setQr(data.totp.qr_code);
  }
  async function verify() {
    const { error } = await db.auth.mfa.challengeAndVerify({
      factorId: id,
      code,
    });
    if (error) return err("Check the six-digit code and try again.");
    setQr("");
    setCode("");
    setEnabled(true);
    done();
  }
  return (
    <article>
      <div>
        <strong>
          {challenge ? "Verify your sign-in" : "Authenticator app"}
        </strong>
        <small>
          {challenge
            ? "Enter the current code from your authenticator."
            : enabled
              ? "Two-step verification enabled."
              : "Add a second verification step to your account."}
        </small>
        {qr && (
          <img
            width="180"
            height="180"
            src={qr}
            alt="Scan this QR code in your authenticator"
          />
        )}
        {(qr || challenge) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verify();
            }}
          >
            <Field name="Verification code">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                required
              />
            </Field>
            <button>Verify</button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      {!challenge && !enabled && !qr && (
        <button onClick={() => void enroll()}>Set up authenticator</button>
      )}
    </article>
  );
}
