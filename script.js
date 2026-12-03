
// GET HTML ELEMENTS

const reviewInput = document.getElementById("reviewInput");
const reviewCount = document.getElementById("reviewCount");
const inputError = document.getElementById("inputError");
const analyseButton = document.getElementById("analyseButton");

const inputScreen = document.getElementById("inputScreen");
const dashboardScreen = document.getElementById("dashboardScreen");

dashboardScreen.addEventListener("click", function (event) {
    const link = event.target.closest(".sidebar-menu a[href^='#']");
    if (!link) return;

    const sectionId = link.getAttribute("href").slice(1);
    const section = document.getElementById(sectionId);
    if (!section) return;

    event.preventDefault();
    section.scrollIntoView({ block: "start" });
});

const brandProfileScreen = document.getElementById("brandProfileScreen");
const brandProfileForm = document.getElementById("brandProfileForm");

document.getElementById("backToBrandProfile").addEventListener("click", function () {
    inputScreen.style.display = "none";
    brandProfileScreen.hidden = false;
    document.getElementById("brandName").focus();
});

brandProfileScreen.hidden = false;
inputScreen.style.display = "none";

brandProfileForm.addEventListener("submit", function (event) {
    event.preventDefault();

    brandProfileScreen.hidden = true;
    inputScreen.style.display = "";
    document.getElementById("reviewInput").focus();
});

const backToReviews = document.getElementById("backToReviews");

const reviewEvidenceList = document.getElementById("reviewEvidenceList");
const totalReviewsValue = document.getElementById("totalReviewsValue");

// COUNT REVIEWS AS THE USER TYPES

reviewInput.addEventListener("input", function () {

    const reviews = reviewInput.value
        .split("\n")
        .map(review => review.trim())
        .filter(review => review !== "");

    const count = reviews.length;

    reviewCount.textContent =
        count + (count === 1 ? " review entered" : " reviews entered");

    inputError.textContent = "";

});

// DISPLAY SUBMITTED REVIEWS ON THE DASHBOARD

function displayReviews(reviews) {

    // CLEAR PREVIOUS REVIEW CONTENT

    reviewEvidenceList.innerHTML = "";

    // DISPLAY EACH SUBMITTED REVIEW

    reviews.forEach(function (reviewRecord) {

        const reviewItem = document.createElement("article");

        reviewItem.className = "review-item";

        const reviewText = document.createElement("p");

        reviewText.textContent = reviewRecord.text;

        reviewItem.appendChild(reviewText);

        reviewEvidenceList.appendChild(reviewItem);

    });

}
 
function attachSentimentLabels(reviews, labels) {
    const allowedSentiments = new Set([
        "positive", "negative", "neutral", "mixed",
    ]);
    const reviewIds = new Set(reviews.map(review => review.id));
    const labelsById = new Map();

    if (!Array.isArray(labels) || labels.length !== reviews.length) {
        throw new Error("Expected one sentiment label per review.");
    }

    for (const { id, sentiment } of labels) {
        if (!reviewIds.has(id) || labelsById.has(id) ||
            !allowedSentiments.has(sentiment)) {
            throw new Error("Invalid or duplicate sentiment label.");
        }

        labelsById.set(id, sentiment);
    }

    return reviews.map(review => ({
        ...review,
        sentiment: labelsById.get(review.id),
    }));
}

function calculateSentimentSummary(classifiedReviews) {
    const counts = {
        positive: 0,
        negative: 0,
        neutral: 0,
        mixed: 0,
    };

    for (const { sentiment } of classifiedReviews) {
        counts[sentiment] += 1;
    }

    const total = classifiedReviews.length;
    const percentages = {};

    for (const sentiment of Object.keys(counts)) {
        percentages[sentiment] = total === 0
            ? 0
            : (counts[sentiment] / total) * 100;
    }

    return { counts, percentages };
}

function renderSentimentCards(classifiedReviews) {
        const { counts, percentages } = calculateSentimentSummary(classifiedReviews);
    const total = classifiedReviews.length;
    renderSentimentChart(percentages, total);

    const cardCounts = {
        positive: counts.positive,
        negative: counts.negative,
        "neutral-mixed": counts.neutral + counts.mixed,
    };

    for (const [category, count] of Object.entries(cardCounts)) {
        const valueElement = document.querySelector(
            `[data-sentiment-value="${category}"]`
        );
        const countElement = document.querySelector(
            `[data-sentiment-count="${category}"]`
        );

        valueElement.textContent = total
            ? `${Number(((count / total) * 100).toFixed(1))}%`
            : "—";

        countElement.textContent = total
            ? `${count} ${count === 1 ? "review" : "reviews"}`
            : "Pending";
    }
}

function renderSentimentChart(percentages, total) {
    const status = document.getElementById("sentimentChartStatus");
    const bar = document.getElementById("sentimentBar");

    status.textContent = total === 0
        ? "Sentiment analysis pending"
        : `${total} ${total === 1 ? "review" : "reviews"} analysed`;

    const descriptions = [];

    for (const [sentiment, percentage] of Object.entries(percentages)) {
        const value = document.querySelector(`[data-chart-value="${sentiment}"]`);
        const segment = document.querySelector(`[data-chart-bar="${sentiment}"]`);
        const label = `${Number(percentage.toFixed(1))}%`;

        value.textContent = total === 0 ? "—" : label;
        segment.style.width = `${percentage}%`;
        descriptions.push(`${label} ${sentiment}`);
    }

    bar.style.display = total === 0 ? "none" : "";
    bar.setAttribute("aria-label", descriptions.join(", "));
}

function renderThemeList(container, themes, sentiment) {
    const reviewsByTheme = new Map();

    for (const mention of themes) {
        if (mention.sentiment !== sentiment || typeof mention.theme !== "string") {
            continue;
        }

        const name = mention.theme.trim();
        if (!name) continue;

        const key = name.toLowerCase();

        if (!reviewsByTheme.has(key)) {
            reviewsByTheme.set(key, { name, ids: new Set() });
        }

        reviewsByTheme.get(key).ids.add(mention.review_id);
    }

    container.replaceChildren();

    if (reviewsByTheme.size === 0) {
        container.textContent = "No themes found.";
        return [];
    }

    const rows = [...reviewsByTheme.values()]
        .sort((first, second) => second.ids.size - first.ids.size);

    for (const { name, ids } of rows) {
        const row = document.createElement("div");
        row.className = "theme-item";

        const title = document.createElement("strong");
        title.textContent = name;

        const count = document.createElement("span");
        count.className = "theme-count";
        count.textContent = ids.size;

        row.append(title, count);
        container.append(row);
    }

    return rows;

}

let themesRequestController;

let positioningRun = 0;

async function loadStrategy(brandProfile, reviews, positioningFindings, run) {
    const output = document.getElementById("marketingStrategyResult");

    try {
        const response = await fetch("/api/strategy", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ brandProfile, reviews, positioningFindings }),
        });

        if (!response.ok) throw new Error("Strategy request failed.");

        const { opportunities } = await response.json();
        if (run !== positioningRun) return;

        if (opportunities.length === 0) {
            output.textContent =
                "This batch did not provide enough evidence for a strategy suggestion.";
            return;
        }

        const list = document.createElement("ol");

        for (const opportunity of opportunities) {
            const item = document.createElement("li");
            const title = document.createElement("strong");
            const detail = document.createElement("p");
            const reviewLabel = opportunity.reviewIds.length === 1 ? "Review" : "Reviews";

            title.textContent = opportunity.action;
            detail.textContent = [
                opportunity.reason,
                opportunity.messaging,
                opportunity.campaign,
                `${reviewLabel} ${opportunity.reviewIds.join(", ")}.`,
            ].filter(Boolean).join(" ");

            item.append(title, detail);
            list.append(item);
        }

        output.replaceChildren(list);
    } catch {
        if (run === positioningRun) {
            output.textContent = "Could not load strategy suggestions for this batch.";
        }
    }
}

async function loadPositioning(brandProfile, reviews) {
    const run = ++positioningRun;
    const strategyOutput = document.getElementById("marketingStrategyResult");
    strategyOutput.textContent = "Waiting for brand positioning findings…";
    const output = document.getElementById("brandPositioningResult");
    output.textContent = "Comparing your brand promise with the reviews…";

    try {
        const response = await fetch("/api/positioning", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ brandProfile, reviews }),
        });

        if (!response.ok) {
            throw new Error("Positioning request failed.");
        }

        const { findings } = await response.json();
        if (run !== positioningRun) return;

        const lines = findings.map(({ promisePart, status, evidence }) => {
            const quotes = evidence
                .map(({ quote, review_id }) => `“${quote}” (review ${review_id})`)
                .join(" · ");

            return `${promisePart} — ${status}${quotes ? ` · ${quotes}` : ""}`;
        });

        output.style.whiteSpace = "pre-line";
        output.textContent = lines.join("\n") ||
            "No positioning findings were returned for this batch.";
                    loadStrategy(brandProfile, reviews, findings, run);
    } catch {
        if (run === positioningRun) {
            output.textContent = "Could not compare the brand promise with this batch. Try analysing the reviews again.";
             strategyOutput.textContent =
                "Strategy suggestions are unavailable because the positioning comparison failed.";
        }
    }
}

async function loadThemes(reviews) {
    themesRequestController?.abort();

    const controller = new AbortController();
    themesRequestController = controller;

    const positiveThemes = document.getElementById("positiveThemes");
    const negativeThemes = document.getElementById("negativeThemes");

    positiveThemes.textContent = "Analysing themes…";
    negativeThemes.textContent = "Analysing themes…";

    document.getElementById("recommendedSteps").textContent =
    "Preparing recommended next steps…";
    

        for (const id of [
        "businessSummaryPraise",
        "businessSummaryConcerns",
        "businessSummaryNextStep",
    ]) {
        document.getElementById(id).textContent = "Analysing reviews…";
    }

    try {
        const response = await fetch("/api/themes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reviews }),
            signal: controller.signal,
        });

        if (!response.ok) {
            throw new Error("Themes request failed.");
        }

        const result = await response.json();

        if (controller.signal.aborted) return;

        if (!Array.isArray(result?.themes)) {
            throw new Error("Themes response was invalid.");
        }

 const [topPraise] = renderThemeList(positiveThemes, result.themes, "positive");
const [topConcern] = renderThemeList(negativeThemes, result.themes, "negative");

document.getElementById("businessSummaryPraise").textContent = topPraise
    ? `${topPraise.name} received praise in ${topPraise.ids.size} ${topPraise.ids.size === 1 ? "review" : "reviews"} in this batch.`
    : "No specific praise was identified in this batch.";

document.getElementById("businessSummaryConcerns").textContent = topConcern
    ? `${topConcern.name} was raised as a concern in ${topConcern.ids.size} ${topConcern.ids.size === 1 ? "review" : "reviews"} in this batch.`
    : "No specific concerns were identified in this batch.";

document.getElementById("businessSummaryNextStep").textContent = topConcern
    ? `Read the feedback about ${topConcern.name} and check what happened in the reported cases.`
    : "Review more customer feedback before deciding what to change.";
    const recommendedSteps = document.getElementById("recommendedSteps");
const recommendation = document.createElement("p");

if (topConcern) {
    const count = topConcern.ids.size;
    const reviewLabel = count === 1 ? "review" : "reviews";

    recommendation.textContent =
        `Investigate ${topConcern.name}: ${count} ${reviewLabel} raised it as a concern. ` +
        `Read ${count === 1 ? "that review" : "those reviews"} and check what happened before deciding what to change.`; 
} else {
    recommendation.textContent =
        "No specific concerns were identified in this batch. Collect more feedback before deciding what to change.";
}

recommendedSteps.replaceChildren(recommendation);
    } catch {
        if (controller.signal.aborted) return;

        positiveThemes.textContent = "Themes unavailable.";
        negativeThemes.textContent = "Themes unavailable.";
        document.getElementById("recommendedSteps").textContent =
            "Unable to prepare recommended next steps. Try analysing the reviews again.";

                document.getElementById("businessSummaryPraise").textContent =
            "Unable to summarise customer praise.";
        document.getElementById("businessSummaryConcerns").textContent =
            "Unable to summarise customer concerns.";
        document.getElementById("businessSummaryNextStep").textContent =
            "Try analysing the reviews again.";
    }
}

// HANDLE THE ANALYSE BUTTON

analyseButton.addEventListener("click", async function () {
    const reviews = reviewInput.value
        .split("\n")
        .map(review => review.trim())
        .filter(review => review !== "");

    if (reviews.length === 0) {
        inputError.textContent =
            "Please enter at least one customer review before continuing.";
        reviewInput.focus();
        return;
    }

    inputError.textContent = "";

    const submittedReviewRecords = reviews.map((text, index) => ({
        id: index + 1,
        text: text,
    }));

    const originalButtonLabel = analyseButton.textContent;
    analyseButton.disabled = true;
    analyseButton.textContent = "Analysing…";

    let classifiedReviews;

    try {
        const response = await fetch("/api/sentiment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reviews: submittedReviewRecords }),
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Sentiment analysis failed.");
        }

        classifiedReviews = attachSentimentLabels(
            submittedReviewRecords,
            result.labels
        );
    } catch (error) {
        inputError.textContent = error.message;
        return;
    } finally {
        analyseButton.disabled = false;
        analyseButton.textContent = originalButtonLabel;
    }

    const analysisResult = {
         brandProfile: {
            name: document.getElementById("brandName").value.trim(),
            targetCustomer: document.getElementById("targetCustomer").value.trim(),
            promise: document.getElementById("brandPromise").value.trim(),
        },
        reviews: classifiedReviews,
        totalReviews: classifiedReviews.length,
    };

    totalReviewsValue.textContent = analysisResult.totalReviews;
    displayReviews(analysisResult.reviews);
    renderSentimentCards(analysisResult.reviews);
     loadThemes(submittedReviewRecords);
     
     loadPositioning(analysisResult.brandProfile, submittedReviewRecords);

    history.pushState({ screen: "dashboard" }, "");

    inputScreen.style.display = "none";
    dashboardScreen.style.display = "flex";
    window.scrollTo(0, 0);
});

// RETURN TO THE REVIEW INPUT SCREEN

backToReviews.addEventListener("click", function () {

    history.back();

    dashboardScreen.style.display = "none";
    inputScreen.style.display = "flex";

    window.scrollTo(0, 0);

});

// HANDLE BROWSER BACK AND FORWARD BUTTONS

window.addEventListener("popstate", function (event) {

    if (event.state && event.state.screen === "dashboard") {

        inputScreen.style.display = "none";
        dashboardScreen.style.display = "flex";

    } else {

        dashboardScreen.style.display = "none";
        inputScreen.style.display = "flex";

    }

    window.scrollTo(0, 0);

});