# GharKhata — Voice-Based Household Expense Manager

GharKhata helps Indian families record shared household expenses by speaking, review spending by category, and track a monthly family budget.

## Prototype features
- Voice input using the browser Web Speech API (English, Hindi and Telugu locale options).
- Expense amount and category extraction with a review-before-save step.
- Shared family ledger with member selection.
- Monthly budget, remaining balance, category breakdown and member totals.
- SQLite storage; no paid API, API key, or `.env` file required.

## Run locally in PyCharm
1. Open this folder in PyCharm Professional.
2. Create/select a Python 3.12 virtual environment.
3. In the terminal run: `pip install -r requirements.txt`
4. Run: `uvicorn app.main:app --reload --host 0.0.0.0 --port 8000`
5. Open `http://localhost:8000` in Google Chrome.

Voice recognition support depends on the browser and its speech service. Use Chrome and allow microphone access. If voice recognition is unavailable, type the expense in the transcript/amount fields and save it. Telugu and Hindi recognition depends on the browser's installed/available language service; test the chosen language on the demo machine.

## Run with Docker
From the project root:
`docker compose up --build`

Then open `http://localhost:8000`. The SQLite database is stored in a named Docker volume (separate from the application code).

## Demo flow
1. Select a family member and English.
2. Click the microphone and say: "I spent 500 rupees on petrol."
3. Check the amount, category and description.
4. Click Save family expense.
5. Show the dashboard total, category chart and member spending.
6. Add another expense and show the shared ledger updating.

## Limitations and honest scope
This is a hackathon prototype, not a bank account, payment system, or financial adviser. Family members are represented by selectable demo profiles; production authentication and invitations are future work. Voice transcription is performed by the browser's speech-recognition service and may require internet access. The app always lets users review and correct extracted details before saving.
