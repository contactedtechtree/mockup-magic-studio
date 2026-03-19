import { useState, useRef } from "react";
import { Upload, Loader2, Download, Camera, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const POSES = [
  { name: "Hands in Pockets", description: "Standing straight with hands in pockets" },
  { name: "3/4 Angle Sideways", description: "Slight 3/4 body angle looking sideways" },
  { name: "Arms Crossed Confident", description: "Arms crossed confident pose" },
  { name: "Leaning Against Wall", description: "Leaning slightly against a wall or desk" },
  { name: "Walking Forward", description: "Walking casually forward" },
  { name: "Relaxed Standing", description: "Relaxed standing pose looking at camera" },
  { name: "Side Profile", description: "Side profile standing pose" },
  { name: "Sitting Pose", description: "Seated professional pose on a stool or chair" },
];

interface GeneratedPose {
  index: number;
  name: string;
  status: "pending" | "generating" | "done" | "error";
  imageUrl?: string;
}

export default function Index() {
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [poses, setPoses] = useState<GeneratedPose[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file.");
      return;
    }
    setUploadedFile(file);
    const reader = new FileReader();
    reader.onload = () => setUploadedImage(reader.result as string);
    reader.readAsDataURL(file);
    setPoses([]);
  };

  const handleGenerate = async () => {
    if (!uploadedFile || !uploadedImage) {
      toast.error("Please upload a model photo first.");
      return;
    }

    setIsGenerating(true);
    const initialPoses: GeneratedPose[] = POSES.map((p, i) => ({
      index: i,
      name: p.name,
      status: "pending",
    }));
    setPoses(initialPoses);

    // Create a session
    const { data: session, error: sessionError } = await supabase
      .from("generation_sessions")
      .insert({
        design_url: uploadedImage,
        product_type: "pose_generation",
        gender: "unspecified",
        ethnicity: "unspecified",
        garment_color: "original",
        status: "processing",
      })
      .select()
      .single();

    if (sessionError || !session) {
      toast.error("Failed to create generation session.");
      setIsGenerating(false);
      return;
    }

    // Generate each pose sequentially
    for (let i = 0; i < POSES.length; i++) {
      setPoses((prev) =>
        prev.map((p) => (p.index === i ? { ...p, status: "generating" } : p))
      );

      try {
        const { data, error } = await supabase.functions.invoke("generate-mockup", {
          body: {
            sessionId: session.id,
            poseIndex: i,
            poseName: POSES[i].name,
            poseDescription: POSES[i].description,
            referenceImage: uploadedImage,
          },
        });

        if (error || !data?.imageUrl) {
          throw new Error(error?.message || "No image returned");
        }

        setPoses((prev) =>
          prev.map((p) =>
            p.index === i ? { ...p, status: "done", imageUrl: data.imageUrl } : p
          )
        );
      } catch (err) {
        console.error(`Pose ${i} failed:`, err);
        setPoses((prev) =>
          prev.map((p) => (p.index === i ? { ...p, status: "error" } : p))
        );
      }
    }

    setIsGenerating(false);
    toast.success("Pose generation complete!");
  };

  const handleDownload = (url: string, name: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name.replace(/\s+/g, "_").toLowerCase()}.png`;
    a.target = "_blank";
    a.click();
  };

  const handleReset = () => {
    setUploadedImage(null);
    setUploadedFile(null);
    setPoses([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const completedCount = poses.filter((p) => p.status === "done").length;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
              <Camera className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">AI Pose Generator</h1>
              <p className="text-sm text-muted-foreground">
                Upload a model photo → Generate 8 professional poses
              </p>
            </div>
          </div>
          {uploadedImage && (
            <button
              onClick={handleReset}
              className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              <RefreshCw className="h-4 w-4" />
              Start Over
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {/* Upload Section */}
        {!uploadedImage ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="group flex w-full max-w-md cursor-pointer flex-col items-center gap-4 rounded-2xl border-2 border-dashed border-border bg-card p-12 transition hover:border-primary hover:bg-accent"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary transition group-hover:bg-primary/10">
                <Upload className="h-7 w-7 text-muted-foreground transition group-hover:text-primary" />
              </div>
              <div className="text-center">
                <p className="text-lg font-semibold text-foreground">Upload Model Photo</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Click to select or drag & drop an image
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  PNG, JPG up to 10MB • Full body photo recommended
                </p>
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>
        ) : (
          <div className="space-y-8">
            {/* Reference + Generate */}
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
              <div className="shrink-0">
                <p className="mb-2 text-sm font-medium text-muted-foreground">Reference Photo</p>
                <img
                  src={uploadedImage}
                  alt="Uploaded model reference"
                  className="h-48 w-48 rounded-xl border border-border object-cover shadow-sm"
                />
              </div>
              <div className="flex flex-1 flex-col items-start justify-center gap-3 pt-6">
                <p className="text-sm text-muted-foreground">
                  The AI will generate <strong>8 professional office-style poses</strong> of
                  the same person with identity consistency.
                </p>
                <button
                  onClick={handleGenerate}
                  disabled={isGenerating}
                  className="flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow transition hover:opacity-90 disabled:opacity-50"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating ({completedCount}/{POSES.length})
                    </>
                  ) : poses.length > 0 ? (
                    <>
                      <RefreshCw className="h-4 w-4" />
                      Regenerate All Poses
                    </>
                  ) : (
                    <>
                      <Camera className="h-4 w-4" />
                      Generate 8 Poses
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Pose Grid */}
            {poses.length > 0 && (
              <div>
                <h2 className="mb-4 text-lg font-semibold text-foreground">Generated Poses</h2>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {poses.map((pose) => (
                    <div
                      key={pose.index}
                      className="group relative overflow-hidden rounded-xl border border-border bg-card shadow-sm"
                    >
                      <div className="aspect-square">
                        {pose.status === "done" && pose.imageUrl ? (
                          <img
                            src={pose.imageUrl}
                            alt={pose.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-secondary/50">
                            {pose.status === "generating" ? (
                              <Loader2 className="h-6 w-6 animate-spin text-primary" />
                            ) : pose.status === "error" ? (
                              <span className="text-xs text-destructive">Failed</span>
                            ) : (
                              <span className="text-xs text-muted-foreground">Pending</span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between p-3">
                        <span className="text-xs font-medium text-foreground">{pose.name}</span>
                        {pose.status === "done" && pose.imageUrl && (
                          <button
                            onClick={() => handleDownload(pose.imageUrl!, pose.name)}
                            className="rounded p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
