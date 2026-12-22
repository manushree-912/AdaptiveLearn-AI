
let user = null;

const supabaseClient = supabase.createClient(
  "https://izpojyuvgodlwflnpdsw.supabase.co",
  "YOUR_EXISTING_SUPABASE_ANON_KEY"
);

async function checkUser() {
  const { data, error } =
    await supabaseClient.auth.getSession();

  if (error || !data.session) {
    window.location.replace("login.html");
    return;
  }

  user = data.session.user;
  updateLearningDashboard();
  loadHistory();
}

checkUser();

supabaseClient.auth.onAuthStateChange((event, session) => {
  if (!session) {
    window.location.replace("login.html");
  } else {
    user = session.user;
  }
});



// Signup
async function signup() {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  const { error } = await supabaseClient.auth.signUp({
    email,
    password
  });

  if (error) {
    alert(error.message);
  } else {
    alert("Signup successful! Check your email if confirmation is required.");
  }
}

// Login
async function login() {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  const { data, error } = await supabaseClient.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    alert(error.message);
    return;
  }

  user = data.user;
  alert("Login successful!");
  await loadHistory();
}

// Magic Login
async function magicLogin() {
  const email = document.getElementById("email").value.trim();

  const { error } = await supabaseClient.auth.signInWithOtp({ email });

  if (error) {
    alert(error.message);
  } else {
    alert("Check your email for the login link!");
  }
}

// Password Reset
async function resetPassword() {
  const email = document.getElementById("email").value.trim();

  const { error } = await supabaseClient.auth.resetPasswordForEmail(email);

  if (error) {
    alert(error.message);
  } else {
    alert("Password reset email sent!");
  }
}

// Generate AI Notes or MCQs
async function generate() {
  const input = document.getElementById("inputText").value.trim();
  const mode = document.getElementById("mode").value;
  const output = document.getElementById("output");

  if (!input) {
    alert("Please enter a topic first!");
    return;
  }

  output.textContent = "Generating with Gemini AI...";

  try {
    const response = await fetch("http://localhost:5000/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: input, mode })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Generation failed");
    }

    if (mode === "MCQs") {
      if (!Array.isArray(data.result?.questions)) {
        throw new Error("The server did not return valid MCQs.");
      }

      displayQuiz(data.result.questions, input);
      output.textContent = "MCQs generated successfully! Attempt your quiz below.";
    } else {
      document.getElementById("quizSection").style.display = "none";
      currentQuestions = [];
      output.textContent =
        typeof data.result === "string"
          ? data.result
          : JSON.stringify(data.result, null, 2);
    }
  } catch (error) {
    console.error("Generation error:", error);
    output.textContent = `Unable to generate content: ${error.message}`;
  }
}

// Load Previous Notes from Supabase
async function loadHistory() {
  if (!user) return;

  const { data, error } = await supabaseClient
    .from("notes")
    .select("*")
    .eq("user_id", user.id);

  if (error) {
    console.error("History error:", error.message);
    return;
  }

  const list = document.getElementById("history");
  if (!list) return;

  list.replaceChildren();

  (data || []).forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item.summary;
    list.appendChild(li);
  });
}

// Clear Text
function clearText() {
  document.getElementById("inputText").value = "";
  document.getElementById("output").textContent = "";
}

// Quiz state
let currentQuestions = [];
let currentQuizTopic = "";

// Display MCQs
function displayQuiz(questions, topic) {
  currentQuestions = questions;
  currentQuizTopic = topic;

  const section = document.getElementById("quizSection");
  const container = document.getElementById("quizQuestions");
  const result = document.getElementById("quizResult");

  if (!section || !container || !result) {
    console.error("Quiz HTML elements are missing.");
    return;
  }

  document.getElementById("quizTopic").textContent = `Topic: ${topic}`;
  result.textContent = "";
  container.replaceChildren();

  questions.forEach((q, index) => {
    const card = document.createElement("div");
    card.className = "feature";
    card.style.marginBottom = "16px";

    const heading = document.createElement("h3");
    heading.textContent = `${index + 1}. ${q.question}`;
    card.appendChild(heading);

    q.options.forEach((option, optionIndex) => {
      const label = document.createElement("label");
      label.style.display = "block";
      label.style.margin = "10px 0";

      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = `question-${index}`;
      radio.value = optionIndex;
      radio.style.width = "auto";
      radio.style.marginRight = "8px";

      label.append(radio, document.createTextNode(option));
      card.appendChild(label);
    });

    container.appendChild(card);
  });

  section.style.display = "block";
  section.scrollIntoView({ behavior: "smooth" });
}

// Submit Quiz
const quizForm = document.getElementById("quizForm");

if (quizForm) {
  quizForm.addEventListener("submit", function (event) {
    event.preventDefault();

    if (currentQuestions.length === 0) {
      document.getElementById("quizResult").textContent =
        "Generate MCQs before submitting the quiz.";
      return;
    }

    let score = 0;
    let unanswered = 0;
    const explanations = [];

    currentQuestions.forEach((q, index) => {
      const selected = document.querySelector(
        `input[name="question-${index}"]:checked`
      );

      if (!selected) {
        unanswered++;
        return;
      }

      const isCorrect = Number(selected.value) === q.correctAnswer;

      if (isCorrect) score++;

      explanations.push(
        `${index + 1}. ${isCorrect ? "Correct" : "Incorrect"} — ${q.explanation}`
      );
    });

    if (unanswered > 0) {
      document.getElementById("quizResult").textContent =
        `Please answer all questions. ${unanswered} unanswered.`;
      return;
    }

    const accuracy = Math.round(
      (score / currentQuestions.length) * 100
    );

    // Save quiz attempt in localStorage
    const attempt = {
      topic: currentQuizTopic,
      score,
      total: currentQuestions.length,
      accuracy,
      date: new Date().toISOString()
    };

    try {
      const attempts = JSON.parse(
        localStorage.getItem("quizAttempts") || "[]"
      );

      attempts.push(attempt);

      localStorage.setItem("quizAttempts", JSON.stringify(attempts));
    } catch (error) {
      console.error("Could not save quiz attempt:", error);
    }

    // Show score FIRST, so dashboard errors cannot hide it
    document.getElementById("quizResult").textContent =
      `Score: ${score}/${currentQuestions.length}\n` +
      `Accuracy: ${accuracy}%\n\n` +
      explanations.join("\n");

    updateLearningDashboard();
  });
}

// Read saved quiz attempts
function getQuizAttempts() {
  try {
    return JSON.parse(localStorage.getItem("quizAttempts") || "[]");
  } catch (error) {
    console.error("Could not read quiz attempts:", error);
    return [];
  }
}

// Detect weak topics using combined quiz attempts
function getWeakTopics() {
  const attempts = getQuizAttempts();
  const topicStats = {};

  attempts.forEach((attempt) => {
    if (!topicStats[attempt.topic]) {
      topicStats[attempt.topic] = { score: 0, total: 0 };
    }

    topicStats[attempt.topic].score += attempt.score;
    topicStats[attempt.topic].total += attempt.total;
  });

  return Object.entries(topicStats)
    .map(([topic, stats]) => ({
      topic,
      accuracy: stats.total
        ? Math.round((stats.score / stats.total) * 100)
        : 0
    }))
    .filter((item) => item.accuracy < 50)
    .sort((a, b) => a.accuracy - b.accuracy);
}

// Update Learning Analytics
function updateLearningDashboard() {
  const attempts = getQuizAttempts();

  const totalQuestions = attempts.reduce(
    (sum, attempt) => sum + attempt.total, 0
  );

  const totalCorrect = attempts.reduce(
    (sum, attempt) => sum + attempt.score, 0
  );

  const accuracy = totalQuestions
    ? Math.round((totalCorrect / totalQuestions) * 100)
    : 0;

  const weakTopics = getWeakTopics();

  const accuracyElement = document.getElementById("overallAccuracy");
  const attemptedElement = document.getElementById("questionsAttempted");
  const weakElement = document.getElementById("weakTopics");
  const recommendationElement =
    document.getElementById("revisionRecommendation");

  if (accuracyElement) {
    accuracyElement.textContent = `${accuracy}%`;
  }

  if (attemptedElement) {
    attemptedElement.textContent = totalQuestions;
  }

  if (weakElement) {
    weakElement.textContent = weakTopics.length
      ? weakTopics.map(item => `${item.topic} (${item.accuracy}%)`).join(", ")
      : "None";
  }

  if (recommendationElement) {
    recommendationElement.textContent = weakTopics.length
      ? `Revise ${weakTopics[0].topic} first. Current accuracy: ${weakTopics[0].accuracy}%.`
      : "Keep practicing to identify topics needing revision.";
  }
}

// Restore dashboard values after page refresh
updateLearningDashboard();

async function logout() {
  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  window.location.replace("login.html");
}
