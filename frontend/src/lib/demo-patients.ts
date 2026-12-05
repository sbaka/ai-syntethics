import type { Patient, Visit } from "@/lib/api"

export interface SuggestedQuestion {
  label: string
  question: string
}

interface VisitFixture {
  number: number
  date: string
  title: string
  clinician: string
  dialogue: readonly string[]
}

function demoPatient(patient: Patient, fixtures: VisitFixture[], questions: SuggestedQuestion[]) {
  const visits: Visit[] = fixtures.map(({ number, date, title, clinician, dialogue }) => ({
    id: patient.id + "-visit-" + number,
    date,
    visit_type: title,
    clinician,
    // These dialogues alternate between the clinician and the patient.
    turns: dialogue.map((text, index) => ({
      line: index + 1,
      speaker: index % 2 === 0 ? "Clinician" : "Patient",
      text,
    })),
  }))

  return { patient, visits, questions }
}

// All people, visits, and test results in these fixtures are fictional.
export const DEMO_PATIENTS = [
  demoPatient(
    {
      id: "seed-samira-chen",
      name: "Samira Chen",
      dob: "1987-02-11",
      sex: "F",
      problems: ["Iron deficiency", "Fatigue"],
    },
    [
      {
        number: 1,
        date: "2026-09-10",
        title: "Fatigue assessment",
        clinician: "Dr. Avery Bell",
        dialogue: [
          "What made you book the appointment?",
          "I've been tired for about two months. I used to take the stairs at work, and now I find myself using the lift by lunchtime.",
          "Are you waking up tired, or does it build up through the day?",
          "Mostly by mid-afternoon. I'm sleeping about seven hours and haven't changed shifts.",
          "Any breathlessness at rest, fainting, or chest pain?",
          "No. I just have to slow down on the stairs. I haven't fainted.",
          "Have your periods changed recently?",
          "The first two days have been heavier for the last few cycles.",
          "Your pulse today is 78. I'll request a blood count and ferritin to see if those explain the fatigue.",
          "Okay. I'd like to know why it's been harder to get through the day.",
          "Let's book a results visit once both tests are back. We don't have a result to interpret today.",
          "I can come back next Thursday.",
        ],
      },
      {
        number: 2,
        date: "2026-09-17",
        title: "Blood test results",
        clinician: "Dr. Avery Bell",
        dialogue: [
          "We have the blood tests from last week. Hemoglobin was 10.8 grams per deciliter and ferritin was 9 micrograms per liter.",
          "Does that explain why the stairs have been harder?",
          "The results are consistent with iron deficiency anemia. The heavier periods you described may be contributing, and we should follow that up.",
          "They're still heavier than usual. I'm not having bleeding between periods.",
          "We discussed starting an oral iron tablet and keeping track of the bleeding. How does that plan sound?",
          "I'd like to try the tablet. I'll keep notes on the first few days of each period.",
          "We'll review how you're getting on in about a month and repeat the blood tests after that.",
          "Can I book the review before I go?",
          "Yes. We'll check symptoms, whether you can tolerate the tablet, and how the periods have been.",
          "I can bring the notes from my phone.",
        ],
      },
      {
        number: 3,
        date: "2026-10-15",
        title: "Medication and symptoms review",
        clinician: "Dr. Avery Bell",
        dialogue: [
          "How did you get on with the iron tablet?",
          "I took it for about three weeks. I stopped last Friday because I was constipated and felt bloated.",
          "Did those symptoms settle after you stopped?",
          "They eased over the weekend. My energy had started to improve before I stopped.",
          "Thanks for bringing the bleeding log. It shows the two heavier days are still happening, with no bleeding between periods.",
          "That's right. I can now get up the stairs without stopping, but I'm still tired in the evening.",
          "We discussed trying a different oral iron preparation and arranging a separate review of the bleeding.",
          "I'd be willing to try a different preparation.",
          "We'll check the blood count and ferritin in late November. There are no repeat results yet.",
          "I'll book the blood test on the way out.",
        ],
      },
      {
        number: 4,
        date: "2026-11-26",
        title: "Repeat blood test review",
        clinician: "Dr. Avery Bell",
        dialogue: [
          "The repeat tests are back. Hemoglobin is now 12.2 grams per deciliter and ferritin is 24 micrograms per liter.",
          "That's good to hear. I'm getting through the workday without that afternoon slump.",
          "How are you tolerating the different preparation?",
          "Much better. I haven't had the constipation I had with the first tablet.",
          "And has there been any change to the heavier bleeding?",
          "The first two days are still heavy. The separate review is booked for December.",
          "We'll repeat the blood count and ferritin in eight weeks and review the bleeding appointment outcome at that point.",
          "I'll keep the log going until then.",
          "Today's follow-up plan is the repeat blood tests and review. We didn't make a further medication change.",
          "Understood. I'll book the test before I leave.",
        ],
      },
    ],
    [
      { label: "Ferritin trend", question: "What was Samira's ferritin at the first results visit and the latest recheck?" },
      { label: "Why tablets changed", question: "Why did Samira stop taking the first iron tablet?" },
      { label: "Follow-up plan", question: "What follow-up was agreed at Samira's latest visit?" },
    ],
  ),
  demoPatient(
    {
      id: "seed-jordan-ellis",
      name: "Jordan Ellis",
      dob: "1996-07-14",
      sex: "X",
      problems: ["Right ankle sprain"],
    },
    [
      {
        number: 1,
        date: "2026-10-26",
        title: "Ankle injury assessment",
        clinician: "Dr. Riley Doran",
        dialogue: [
          "Tell me what happened to your ankle.",
          "I rolled my right ankle stepping off a curb on Saturday. It puffed up on the outside that evening.",
          "Were you able to get home on it?",
          "Yes, slowly. At the moment I can walk for about eight minutes on flat ground before I start limping.",
          "Where is it sore when you walk?",
          "Around the outside of the ankle. Stairs are the worst, especially coming down.",
          "On exam there's mild swelling on the outside and tenderness in the soft tissue there. You can take four steps here.",
          "I can do that. It's the longer stretches that get me.",
          "The working diagnosis is a right lateral ankle sprain. We discussed the recovery plan and agreed on a physiotherapy review, particularly because you want to get back to running.",
          "I'd like to walk to the station normally first. Running can wait.",
          "We'll reassess if your ability to bear weight worsens or the swelling increases. There was no imaging done today.",
          "Okay. I'll let the clinic know if it gets worse.",
        ],
      },
      {
        number: 2,
        date: "2026-11-10",
        title: "Physiotherapy review",
        clinician: "Morgan Hale, PT",
        dialogue: [
          "What can you do comfortably now compared with the first week?",
          "I walked to the station yesterday, about 15 minutes. I didn't limp, but I still use the handrail coming down stairs.",
          "Has the swelling settled?",
          "Mostly. It still looks a little puffy after I'm on my feet all day.",
          "On the balance test you managed 12 seconds on the right and 28 seconds on the left.",
          "It felt wobbly on the right even though it didn't hurt much.",
          "We practiced a balance exercise together and agreed to review stairs and walking tolerance at the next visit.",
          "I can fit that in while I'm waiting for the kettle.",
          "We haven't discussed starting running yet. Let's see how the ankle responds to the longer walks first.",
          "That's fine. Getting down the stairs without holding on would be a good milestone.",
        ],
      },
      {
        number: 3,
        date: "2026-12-01",
        title: "Return-to-activity review",
        clinician: "Morgan Hale, PT",
        dialogue: [
          "How did walking and stairs go since the last appointment?",
          "I managed a 25-minute walk on Sunday without limping. I can come down the stairs without the handrail now.",
          "Any swelling the following morning?",
          "None after that walk. The ankle still feels a little stiff when I first get up.",
          "On today's balance test you held 26 seconds on the right and 29 seconds on the left.",
          "That felt much steadier than last time.",
          "We discussed a gradual return to running and agreed that you'll note how the ankle feels the next morning after your first walk-jog.",
          "I'll try it on my usual flat route and write down what happens.",
          "We'll check in by phone in two weeks to review that first outing and whether swelling returns.",
          "A phone check-in works for me.",
        ],
      },
    ],
    [
      { label: "Walking progress", question: "How did Jordan's walking tolerance change from the first to the latest visit?" },
      { label: "Return to running", question: "What did Jordan and the clinician agree on about returning to running at the latest visit?" },
      { label: "Balance results", question: "What were Jordan's right ankle balance results at the two physiotherapy visits?" },
    ],
  ),
  demoPatient(
    {
      id: "seed-mateo-laurent",
      name: "Mateo Laurent",
      dob: "1978-04-22",
      sex: "M",
      problems: ["Episodic headaches"],
    },
    [
      {
        number: 1,
        date: "2026-10-07",
        title: "Headache assessment",
        clinician: "Dr. Avery Bell",
        dialogue: [
          "How often have the headaches been happening?",
          "About twice a week over the last six weeks. They usually start by the time I get home after a late shift.",
          "How would you describe them?",
          "A dull ache behind my forehead. Once I turned the lights down because they were bothering me.",
          "Have any started suddenly or woken you from sleep? Any weakness or trouble speaking with them?",
          "No. They build gradually and I've never had weakness or trouble speaking.",
          "Your neurologic exam in clinic today was unremarkable. What do you notice about your routine on those days?",
          "On late shifts I often miss lunch, but I haven't checked whether it lines up.",
          "Let's keep a headache diary with the time, how long the headache lasts, your sleep, and when you last ate.",
          "I'll start tonight. I have a notes app I can use.",
          "We'll review the diary at the next visit. We didn't start a new medication today.",
          "That gives me something concrete to look at.",
        ],
      },
      {
        number: 2,
        date: "2026-11-19",
        title: "Headache diary review",
        clinician: "Dr. Avery Bell",
        dialogue: [
          "You brought the diary. How many headache days did you log in the last four weeks?",
          "Three days. Before the diary it felt more like twice a week.",
          "What did the three days have in common?",
          "I'd skipped lunch on all three. Two of those days followed a night with about five hours of sleep.",
          "Were there any new symptoms, or a change to how the headaches came on?",
          "No. They still built slowly. None woke me up, and the longest lasted three hours.",
          "The diary shows an association with missed meals, though it's a small number of episodes.",
          "On the other late shifts I brought something to eat. That seemed easier than trying to go out on a break.",
          "We agreed to continue the diary for four more weeks and revisit the frequency at the follow-up.",
          "I'll add a note for the days without a headache too.",
          "That's helpful. We didn't make a medication change today.",
          "I'll book the follow-up for December.",
        ],
      },
    ],
    [
      { label: "Headache frequency", question: "How did Mateo's reported headache frequency compare with the diary review?" },
      { label: "Diary patterns", question: "What patterns did Mateo report on his three headache days?" },
      { label: "Check for MRI", question: "What did Mateo's brain MRI show?" },
    ],
  ),
]
