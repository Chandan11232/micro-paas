import { useState } from "react";
import {
  Terminal,
  Rocket,
  CheckCircle,
  AlertCircle,
  Loader2,
} from "lucide-react";
import "./App.css"; // We will rely on default styling for now

function App() {
  const [prompt, setPrompt] = useState("");
  const [isDeploying, setIsDeploying] = useState(false);
  const [deployedUrl, setDeployedUrl] = useState(null);
  const [error, setError] = useState(null);

  const handleDeploy = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    setIsDeploying(true);
    setDeployedUrl(null);
    setError(null);

    try {
      // Talking to your local Engine Room!
      const response = await fetch("http://localhost:9000/deploy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Deployment failed");
      }

      setDeployedUrl(data.url);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsDeploying(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.header}>
          <Terminal size={28} color="#00ffcc" />
          <h1 style={styles.title}>Micro-PaaS AI Deployer</h1>
        </div>

        <p style={styles.subtitle}>
          Describe the Node.js microservice you want to build, and the AI will
          generate, containerize, and deploy it locally.
        </p>

        <form onSubmit={handleDeploy} style={styles.form}>
          <textarea
            style={styles.textarea}
            placeholder="e.g., Create an Express API with a /joke route that returns a random programming joke..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={isDeploying}
            rows={4}
          />
          <button
            type="submit"
            style={{
              ...styles.button,
              opacity: isDeploying || !prompt ? 0.7 : 1,
            }}
            disabled={isDeploying || !prompt}
          >
            {isDeploying ? (
              <>
                <Loader2 size={20} className="spinner" /> Building
                Infrastructure...
              </>
            ) : (
              <>
                <Rocket size={20} /> Deploy Microservice
              </>
            )}
          </button>
        </form>

        {/* Success State */}
        {deployedUrl && (
          <div style={styles.successBox}>
            <CheckCircle color="#10b981" size={24} />
            <div>
              <h3 style={{ margin: 0, color: "#10b981" }}>
                Deployment Successful!
              </h3>
              <a
                href={deployedUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={styles.link}
              >
                {deployedUrl}
              </a>
            </div>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div style={styles.errorBox}>
            <AlertCircle color="#ef4444" size={24} />
            <div>
              <h3 style={{ margin: 0, color: "#ef4444" }}>Build Failed</h3>
              <p style={{ margin: 0, fontSize: "14px" }}>{error}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Inline styles for a quick, sleek dark-mode UI without needing to configure Tailwind yet
const styles = {
  container: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0f172a",
    fontFamily: "system-ui, sans-serif",
    padding: "20px",
  },
  card: {
    backgroundColor: "#1e293b",
    padding: "40px",
    borderRadius: "12px",
    width: "100%",
    maxWidth: "600px",
    boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)",
    color: "white",
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    marginBottom: "16px",
  },
  title: { margin: 0, fontSize: "24px", fontWeight: "bold" },
  subtitle: {
    color: "#94a3b8",
    fontSize: "15px",
    lineHeight: "1.5",
    marginBottom: "24px",
  },
  form: { display: "flex", flexDirection: "column", gap: "16px" },
  textarea: {
    padding: "16px",
    borderRadius: "8px",
    border: "1px solid #334155",
    backgroundColor: "#0f172a",
    color: "white",
    fontSize: "16px",
    resize: "vertical",
    outline: "none",
  },
  button: {
    padding: "14px",
    borderRadius: "8px",
    border: "none",
    backgroundColor: "#3b82f6",
    color: "white",
    fontSize: "16px",
    fontWeight: "bold",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    transition: "all 0.2s",
  },
  successBox: {
    marginTop: "24px",
    padding: "16px",
    backgroundColor: "#064e3b",
    borderRadius: "8px",
    border: "1px solid #059669",
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
  errorBox: {
    marginTop: "24px",
    padding: "16px",
    backgroundColor: "#7f1d1d",
    borderRadius: "8px",
    border: "1px solid #dc2626",
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
  link: {
    color: "#34d399",
    textDecoration: "none",
    fontWeight: "bold",
    fontSize: "18px",
    display: "block",
    marginTop: "4px",
  },
};

export default App;
