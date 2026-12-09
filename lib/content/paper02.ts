import { group } from "./build";
import type { Paper } from "../question";

const listening = [
group("A booking at the community kitchen", 1, `
form|Customer’s surname|bell|The caller spells Bell, with two Ls.||1,0
form|Name of the booked room|orchard|The customer selects the Orchard Room.||1,0
table|Room capacity in people|18|The maximum is eighteen people.||0,1
note|The group must bring its own ___.|aprons|Aprons are the only item the kitchen does not provide.||1,0
short|How many pounds is the deposit?|35|The booking requires thirty-five pounds now.||0,1
mc|Which way should the group enter?|C|The reception inside the side entrance is staffed in the evening.|Through the garden~Through the market~Through the side entrance
sentence|The workshop begins at ___.|6 pm~6 p.m.|The room opens earlier but the agreed start is six.||2,1
note|The organiser must report any ___.|allergies|The form asks for any food allergies.||1,0
match|How are unused ingredients collected?|B|The night porter collects ingredients from the fridge.|Reception~Night porter~Cleaning team
short|On which day is the booking balance due?|friday|The balance is due on Friday.||1,0
`, [
"A: Elm Street Community Kitchen. How can I help?",
"B: I'm organising a bread-making workshop for a group of students. My colleague called and asked about a room, but I don't think she confirmed it.",
"A: I can check. Could I take your surname first?",
"B: Bell, B E L L. My colleague is Asha Patel. We looked at photographs of the Garden Room, but on the website I noticed that the Orchard Room has a larger work surface.",
"A: That's right. The Orchard Room is available on the evening you requested. Up to eighteen people can work in it safely. We can put more chairs in if you're just giving a talk, but the eighteen-person limit applies if everyone is using the equipment.",
"B: That's fine. We have sixteen participants. Do they need to bring utensils?",
"A: No, the room has bowls, scales, cloths and oven gloves. They should bring their own aprons; we don't have enough of those to lend. You'll find a printed list of equipment just inside the door.",
"B: How much do we pay to secure the room?",
"A: The deposit is thirty-five pounds. That's part of the total cost, not an extra cleaning charge. You can pay it by card while we're on the phone or use the reference on the booking confirmation.",
"B: Is the main entrance easy to find from the bus stop?",
"A: The main entrance through the market is closed in the evening. Use the side entrance, where the reception is staffed. There's also a gate through the garden, but it's used only by deliveries.",
"B: We'll get there at about half past five, if that's all right. We'd like the workshop itself to start at six in the evening.",
"A: I'll put six down as the start time. The room will be open twenty minutes earlier, so there is space to set things out. Please also use the form to tell us about any food allergies in the group.",
"B: Can we leave ingredients behind if the supplier brings too much?",
"A: You can put unused ingredients in the communal fridge. Label them and the night porter will collect them at closing. Don't leave flour on the work surface for the cleaning team, as they'll assume it's waste.",
"B: And the final payment?",
"A: Pay the balance on Friday. The confirmation lists all of that, and you can call this number if you need to change the headcount.",
]),
group("An evening at the design centre", 11, `
map|First-aid point|A|It is the first space on the left from the entrance.|A~B~C~D| |NORTH ↑~C · corridor · D~A · entrance · B
map|Exhibition office|D|It is at the far end on the right.|A~B~C~D| |NORTH ↑~C · corridor · D~A · entrance · B
mc|Why were the display tables moved?|B|The move created a wider clear aisle.|To bring them closer to the windows~To widen the main aisle~To hide an electrical cable
mc|Where should visitors leave large bags?|C|Large bags go in the lockers downstairs.|Under a bench~In the exhibition office~In downstairs lockers
multi|Which TWO activities need an advance ticket?|B~E|Both screen printing and the material demonstration require tickets.|Archive browsing~Screen printing~Drawing table~Gallery walk~Material demonstration
diagram|Which area of the demonstration bench will get hot?|C|The heated pad is on the right-hand end.|Left end~Centre~Right end| |A SAMPLE TRAYS · B WORK AREA · C HEATED PAD
note|Printed guides are available in ___ languages.|3|Guides are printed in three languages.||0,1
short|What is the name of the exhibition catalogue?|second forms|The catalogue is titled Second Forms.||2,0
mc|What will happen at the end of the evening?|C|Staff will lead the group out through the courtyard.|The main shop will open~Visitors can stay in the workrooms~Staff will guide visitors out
`, [
"Good evening and welcome to the Design Centre. Tonight you can tour the studios, meet people whose work is in the exhibition, and try some short activities. Before you move into the gallery, here are a few practical points.",
"On the plan, you are at the south entrance. The first-aid point is the first space on your left. There is usually a volunteer there. The exhibition office is farther away, at the north end on the right. If a member of staff asks you to bring a form to the office, follow the right side of the corridor until you reach the last door.",
"Some of you may remember the long display tables in the middle of last year's exhibition. We have moved them towards the walls to make the main aisle wider. They aren't easier to light there, and that wasn't the aim. Please keep the aisle clear so people can move around displays without stepping back into another group.",
"You can carry a small handbag, but leave umbrellas and large bags in the downstairs lockers. They are free to use. The exhibition office cannot store them, and please do not put them under the benches.",
"Most of the stations are open to anyone. You can browse the archive, use the drawing table or join a short gallery walk without booking. Screen printing and the demonstration of recycled materials require a ticket in advance. Both activities use equipment that can only take a small group at a time. If you have a ticket for either, look at the number before you go to the workroom, because rooms change during the evening.",
"At the recycled-materials bench, samples are laid out at the left end. The demonstrator works in the centre. The heated pad at the right-hand end will get hot, even when its indicator light is off. You may handle a finished sample after the demonstrator puts it in a tray. Do not move the pad or its cable.",
"Printed guides are available in three languages. If you prefer to read on your phone, there is a link at the top of the ticket page. Our catalogue, Second Forms, is sold at the entrance. It includes pieces that are not in the exhibition because those designs are still being developed.",
"At half past nine the workrooms and shop will close. Staff will lead visitors out through the courtyard, which is closer to the late bus stop than the main entrance. Please follow the signs so you do not end up near the loading area.",
]),
group("Testing a wayfinding project", 21, `
mc|What do the students want to find out?|C|They want to measure how easily visitors find an unfamiliar room.|Which map can be printed fastest~How people choose a subject~How easily people find an unfamiliar room
match|Mei|A|Mei prepares two versions of the map.|Map design~Recruitment~Timekeeping
match|Owen|C|Owen keeps time during each trial.|Map design~Recruitment~Timekeeping
match|Nadia|B|Nadia recruits people unfamiliar with the building.|Map design~Recruitment~Timekeeping
mc|Why will each participant see only one map?|B|The route would already be familiar on a second trial.|To reduce printing costs~To avoid a learning effect~To keep maps confidential
table|Target number of people in each group|12|The target is twelve participants per map.||0,1
note|The destination will be a small ___.|seminar room|They choose a seminar room on level two.||2,0
short|What will observers count in addition to time?|wrong turns|Observers count wrong turns.||2,0
mc|How will the maps be distributed?|A|Participants will draw a card at random.|Random assignment~Choice by the participant~Alternating by arrival day
summary|Participants’ closing comments will be recorded in a ___.|logbook|The team will keep a logbook for short comments.||1,0
`, [
"A: Right, we've got the building manager's permission for the wayfinding project. Let's agree exactly what our trial is trying to find out.",
"B: We should find out how easily first-time visitors locate an unfamiliar room. We can print the two maps in the same format. The project isn't about how fast we can produce a map or how new students select their subject.",
"A: Mei can make the two versions of the map. One will follow the architect's floor plan and mark all public doors. The other will simplify the first floor and draw attention to a few reference points. Both should use the same labels so we change the design without changing the names of places.",
"B: Owen offered to keep time. Nadia said she could recruit volunteers who don't already use the building. When she sends the invitation, she should check that their classes are in a different building. A person who comes here daily could find the room without looking at either map.",
"A: We considered having everybody try both maps, but then they would know the route on the second attempt. Let's give each person one map.",
"B: Good. We have a target of twelve people per map, so twenty-four altogether. If the pilot shows a problem with the task, we should fix it before we start the main trial and leave the pilot results out of the comparison.",
"A: Which destination should we pick? The reception is too obvious, and the top-floor lecture theatre is closed on some days.",
"B: There's a small seminar room on level two, about halfway between two staircases. On weekdays it'll be available after four. We can start everybody from the same spot just inside the entrance.",
"A: Apart from timing the trip, the observer can count wrong turns. We'll need a clear rule for a wrong turn. If somebody glances into a doorway and carries on, that shouldn't count. If they walk along a corridor that takes them away from the destination and then have to come back, it should.",
"B: Let's put the map type on a set of cards. Each person draws one at random. We shouldn't let people choose, because someone who already likes visual diagrams might choose the simplified one.",
"A: After they arrive, ask what they looked at first and if there was a point where they lost confidence. Put these short comments in a logbook. Record a participant number, not a name. That will help us explain differences the numerical results might show.",
]),
group("How archives preserve sound", 31, `
note|Very early audio is sometimes recorded on wax ___.|cylinders|Wax cylinders are the first container described.||1,0
diagram|Which stage inspects the condition of the item?|A|The intake inspection comes first.|Intake~Transfer~Access~Review| |A INTAKE → B TRANSFER → C ACCESS → D REVIEW
flow|After the surface check, staff make a digital ___.|transfer|The next preservation step is a digital transfer.||1,0
mc|Why is the first digital version kept unedited?|B|It preserves evidence before processing decisions are made.|It saves space~It preserves original evidence~It plays more loudly
sentence|A copy for listening may have unwanted ___ reduced.|noise|The access copy may reduce distracting noise.||1,0
table|Minimum independent locations for backup|2|At least two independent locations are required by the example.||0,1
short|Which term names a value used to check for file changes?|checksum|The verification value is a checksum.||1,0
mc|What can restrict public release?|C|Consent and rights may limit public release.|The age of the building~The number of loud sounds~Conditions of consent
note|Cataloguers note the date and ___ when known.|location|The catalogue stores the date and location of a recording.||1,0
mc|What does the lecturer say preservation ultimately requires?|A|Continuing checks and documentation are needed.|Ongoing checks and documentation~A single large-format copy~Converting everything to the same recording speed
`, [
"A sound archive holds performances, interviews, environments and sometimes commercial records. Its job is to preserve the sound and the evidence needed to interpret it. The oldest objects in a general collection may be wax cylinders. Later recordings can be on discs or magnetic tape, and each medium brings different problems.",
"The first formal stage is intake. An archivist inspects the item under a light, records damage and identifies the format. A tape with a torn edge should not go straight into a machine. Nor should a dusty cylinder be cleaned using an abrasive product. The intake record helps another member of staff understand the decision to delay a transfer.",
"After this surface check and any necessary treatment, staff make a digital transfer. Different machines run at different speeds, so it is important to record which setup was used. A wrong speed can change both the pitch and the apparent length of an interview. A note attached to the transfer can allow people to revisit the decision later.",
"The first digital version is held as a preservation copy. It is kept unedited so that future archivists have the evidence available before anybody removes clicks or adjusts the loudness. Processing can make listening more comfortable, but it may also remove cues a researcher wants to study. The archive can produce a separate access copy in which distracting noise is reduced. The original transfer remains available under controlled conditions.",
"Digital storage doesn't remove the need to plan for loss. Imagine an archive with two copies of a file inside one building. A single incident could affect both. A preservation policy therefore often requires at least two independent locations for backup. Some institutions keep a third copy to allow for maintenance without reducing their protection.",
"To detect a file change, the archive calculates a checksum. The value is recalculated later and compared with the earlier value. It is not a description of the sound, and it cannot tell staff whether a transfer was done at the right speed. Its purpose is to detect certain changes to the stored file, so that staff can investigate and if necessary replace it from another copy.",
"Public access is a separate decision. An interview might be technically easy to publish, but the terms of consent or the rights held by a performer may prevent open release. Institutions may offer supervised listening on site or delay public release until an agreed date. Check the catalogue before assuming a recording can be reused in a film.",
"Cataloguers record the date and location when those details are known. They also note how the information was obtained, since a date written on a box may be less reliable than a dated interview transcript. A useful catalogue can preserve doubt without making it difficult to find the item.",
"In the end, preservation is ongoing. Storage media change, and files have to be checked, copied and documented again over the life of a collection. The task continues even when nobody requests that particular recording for several years.",
]),
];

const reading = [
group("The changing role of public clocks", 1, `
tf|Early tower clocks all displayed minutes on the dial.|False|Paragraph A says some early dials had no minute hand.
tf|Railway networks made inconsistent town time more awkward.|True|Paragraph B explains the effect on timetable coordination.
tf|The article identifies the most expensive public clock to restore.|Not Given|No comparative restoration cost is given.
tf|The clock in the station was deliberately set ahead.|True|Paragraph E describes a clock set two minutes ahead.
info|A dispute about who should carry out regular work|C|The dispute concerns the people expected to wind the clocks.|A~B~C~D~E~F~G
info|Examples where members of the public record faults|F|Paragraph F describes a public logging project.|A~B~C~D~E~F~G
info|A distinction between a visible clock and its internal mechanism|D|Paragraph D explains that the visible face can survive a replacement mechanism.|A~B~C~D~E~F~G
sentence|The earliest clocks could signal to people using a ___.|bell|Paragraph A explains the importance of an audible bell.||1,0
short|What did the railway publish to coordinate journeys?|timetables|Paragraph B mentions the coordination of timetables.||1,0
table|The station’s displayed time was ahead by ___ minutes.|2|Paragraph E records a two-minute difference.||0,1
summary|Maintainers used a written ___ to report irregularities.|register|Paragraph C names the written register.||1,0
mc|Why may replacing a mechanism be acceptable to a curator?|B|The curator can retain the design and document the original parts.|The dial always changes anyway~Appearance can survive and the original can be documented~Old parts are all identical
mc|What does the author see as the main subject behind public timekeeping?|C|The article relates clocks to habits and shared coordination.|The invention of the minute hand~Commercial clock manufacture~How people coordinate shared life
`, `
A. A public clock used to announce the approximate time to people who could neither see the dial nor own a watch. Some early dials did not have a minute hand. A bell sounded at intervals and was heard by people in surrounding streets, marking the beginning or end of an activity. A clock could therefore organise a local routine even if travellers arriving from the next town discovered its noon was several minutes different. The same system could serve people differently depending on where they worked. In a quiet courtyard an individual might distinguish one bell from another, while a worker inside a noisy workshop had to rely on the owner to announce a break. Distance from the tower and the construction of a roof both changed what could be heard. Historical records about bells therefore reward close reading. A note that a signal could be heard across a town may describe the experience of a visitor on a still day, and need not tell us what it was like in the busiest part of the market. Its significance was not confined to mechanical accuracy. It offered an agreement about when a public day would begin, who could hear that agreement and how far it reached.

B. Railway networks changed the cost of such differences. A train set off according to a timetable that had to match the times used at stations far apart. When each town kept its own time, connections became harder to coordinate. The change to a common time did not immediately remove local clocks or erase their accumulated habits. Some stations displayed more than one reference while passengers adjusted. Newspaper notices explained the new times, and station staff repeatedly dealt with questions from travellers who understood a departure according to the clock on their own street.

C. Maintenance was itself a public matter. When a town obtained a new clock, contributors sometimes assumed that the institution which owned the building would supply a worker to wind it. The institution sometimes argued that this responsibility had not been included in the donation. Surviving records show arguments about which employee should do the work and how often they would have access to a locked tower. Once a division of labour was agreed, it was common for maintainers to report irregularities in a written register. These details tell historians something important about daily operation that an inventory of clocks cannot.

D. A clock's visible face and its internal mechanism have different lifetimes. A metal dial can survive when a series of movements behind it breaks down or is replaced. A curator may support fitting a modern mechanism if it makes the face useful again and the original parts can be recorded and preserved elsewhere. Another curator may keep the historic movement in place, accepting an occasional stoppage as part of preserving the object. The choice depends on the location, the condition of the material and the purpose of the collection.

E. Accuracy had its own exceptions. Staff at one busy station intentionally set a clock two minutes ahead so people approaching the platforms would have a little more time to reach the train. The platform clocks stayed on standard time. What looked like a fault was a small attempt to influence behaviour. The practice later ended when passengers began comparing public displays with time on portable devices and the difference caused confusion. It illustrates a wider tension between a clock as a shared signal and a clock as a precise measurement.

F. Keeping public clocks in view has recently become an activity in which people take part without being specialist maintainers. A local project invited residents to record stopped clocks or dials that lost time, together with photographs and dates. The observations helped staff distinguish intermittent problems from clocks that had not run for years. When a clock was inside a private building, participants submitted what could be seen from the street. Staff could compare accounts without collecting the identities or daily movements of individual observers.

G. The public clock may be a minor source of daily information now, but the record around it says much about how people coordinate shared life. Agreements about the time were maintained through repairs and sometimes contested over ownership, working hours and travel. A restored clock may thus be valued for more than the quality of its workmanship. It can still show how decisions about a common schedule are made, and how an agreement can become visible in public space.
`),
group("The work hidden inside a school garden", 14, `
headings|Choose the heading for Paragraph A.|B|The opening contrasts visible construction with ongoing maintenance.|Measuring success~Work beyond the opening day~A predictable water supply~Curricular timing~Handing on responsibilities~A question of access
headings|Choose the heading for Paragraph B.|C|It covers measuring and improving water supply.|Measuring success~Work beyond the opening day~A predictable water supply~Curricular timing~Handing on responsibilities~A question of access
headings|Choose the heading for Paragraph C.|D|It deals with matching work to the school calendar.|Measuring success~Work beyond the opening day~A predictable water supply~Curricular timing~Handing on responsibilities~A question of access
headings|Choose the heading for Paragraph D.|E|It concerns transitions between student groups.|Measuring success~Work beyond the opening day~A predictable water supply~Curricular timing~Handing on responsibilities~A question of access
headings|Choose the heading for Paragraph E.|F|The paragraph explores distribution of opportunities to participate.|Measuring success~Work beyond the opening day~A predictable water supply~Curricular timing~Handing on responsibilities~A question of access
headings|Choose the heading for Paragraph F.|A|The paragraph discusses how results should be measured.|Measuring success~Work beyond the opening day~A predictable water supply~Curricular timing~Handing on responsibilities~A question of access
features|Which crop was chosen because it could be harvested within a term?|B|The group chose radishes for their short growing period.|Runner beans~Radishes~Squash~Mint
features|Which crop is given as an example of a long summer schedule?|C|Squash needed care while classes were away.|Runner beans~Radishes~Squash~Mint
sentence|The water gauge gave a reading for the shared ___.|tank|The gauge was installed on a communal tank.||1,0
note|The old group left annotated ___ for the new group.|maps|The maps showed what had grown and where.||1,0
short|Which format allowed students to report results without a public presentation?|logbooks|Logbooks provided another way to report outcomes.||1,0
mc|What did the garden team change after observing who did the lifting?|B|It allocated responsibilities by rotation.|It hired a mechanical lift~It rotated the duties~It stopped lifting tasks entirely
mc|Which result would the author consider valuable?|C|Understanding a failed or partial crop can be educational.|A photograph taken at opening~Replacing all experiments with reliable varieties~A well-documented crop failure
`, `
A. School gardens often appear in an opening-day photograph. The beds have just been filled, the signs are painted and a donor may stand beside a class holding spades. Months later, the less visible work starts to determine what pupils learn. A gate has to be unlocked, plants need water when there is no lesson outside, and a teacher has to remember where the tools were left. These are ordinary maintenance problems, but they influence whether a garden becomes a dependable part of schooling or remains an attraction rarely used by classes. One school found that after the first term teachers could remember when the garden had opened but could not say who had permission to move tools between rooms. The problem became clear during a mathematics lesson that needed measuring tapes. A pupil suggested keeping the tapes separate from the material for practical work, so a class would not find its equipment in the wrong place halfway through the lesson. The suggestion seems modest, yet it shows that a garden depends on rules of access as much as on the soil in its beds.

B. Access to water is often the most immediate test. One garden used a shared tank fed by a low roof. After several dry weeks, pupils were surprised to find that the tank was almost empty. Staff installed a water gauge, and the class made readings before and after weekends. They learned how much water a certain group of beds used, which plants needed frequent attention and when a second supply was necessary. Hiding the readings from pupils would have made irrigation easier to organise in the short term. Making the supply visible turned a routine duty into part of the project.

C. Vegetables follow a different calendar from schools. The harvest for a bed of squash often falls after a long summer period when ordinary classes are away. In one project the staff planted radishes for a short unit, because they could be harvested within a term and used to compare growing methods before the pupils moved to their next class. Longer-season crops remained available for volunteers who could visit in the holidays. The decision depended less on the value of one vegetable than on how much of its development the students could actually observe.

D. A change of classes creates another risk. The group that planned a bed may leave before the plants finish growing. A team tested a short handover in which the old group left annotated maps. These showed what had grown in each area, where germination failed and where a particularly shaded corner had affected a crop. Receiving pupils were free to try something else, but their first decisions could build on evidence. The maps also recorded mistakes that a verbal handover might have quietly dropped, including a disagreement about how often the bed had been watered.

E. The opportunity to take part is not equally distributed simply because a class goes outside together. In one school the same few students did the lifting while others spent much of the session taking notes. The team rotated duties so everyone could take measurements, carry supplies where appropriate and formulate questions. It also added raised working surfaces and created some jobs that could be done from a seated position. These changes broadened participation without assuming that every student should do exactly the same task, or that participation had to be visible in the photograph.

F. How a school measures success can determine what teachers are willing to attempt. If success means harvesting a fixed weight of produce, a teacher may select only varieties that are already reliable. If it also means learning how to document a process, a failed crop can be worthwhile. Some pupils explained observations orally; others used logbooks rather than making a public presentation. A project can produce less food than planned and still give students a record of how evidence changed their decisions. In this sense the hidden work is a central part of the learning.
`),
group("What we mean by durable packaging", 27, `
yn|The author believes reusable packaging always has lower impacts.|No|The result depends on returns, cleaning, and transport.
yn|The author regards clear collection arrangements as part of product design.|Yes|Paragraph D treats the return system as part of the product.
yn|The author ranks glass above metal in every retail setting.|Not Given|No universal glass-to-metal ranking is provided.
yn|The author says loss rates are irrelevant in systems with deposits.|No|Paragraph C explains that deposits do not eliminate losses.
yn|The author argues that the same package may perform differently in two cities.|Yes|Paragraph E illustrates this with different travel networks.
info|The effect of washing partly loaded machines|B|Paragraph B compares washing loads.|A~B~C~D~E~F~G
info|A comparison between a city-centre route and a suburban route|E|Paragraph E discusses both route types.|A~B~C~D~E~F~G
info|A label that helps people tell which container to return|D|Paragraph D describes a distinctive label.|A~B~C~D~E~F~G
endings|A replacement deposit may help an operator…|A|The deposit can cover part of the cost of a lost container.|cover part of the cost of losses~avoid recording any returns~remove the need to wash packages
endings|Adding a collection point near a regular route may…|C|It can help make returns part of an existing journey.|reduce all material costs to zero~increase transport distances in every case~avoid a dedicated return journey
summary|The comparison should measure the number of completed ___.|uses|Paragraph A distinguishes potential durability from completed uses.||1,0
short|What did the suburban retailer use for returns on delivery days?|vans~delivery vans|The retailer accepted returns on its existing vans.||2,0
mc|What is the purpose of the two stores described in Paragraph C?|B|They show that similar deposit schemes can produce different patterns.|To compare three packaging materials~To show deposits do not guarantee the same return rates~To argue for banning deposits
mc|What does the writer recommend companies publish?|C|The assumptions and real return and wash figures should be public.|Only container weights~A recommended national deposit~Assumptions and operating figures
`, `
A. When a producer calls a package durable, it usually means the package can survive repeated use. That is an engineering property, not yet an account of what happens after a sale. A thick container may be able to survive fifty trips and happen to make only three. Its environmental performance then depends on a small number of completed uses, as well as on materials, cleaning and transport. The most important question for a comparison is how many times a real package completes the relevant service under the conditions in which it is sold. Laboratory testing still has a role. A drop test may show that a lid stays attached or that a handle can tolerate repeated lifting. These are useful measurements because operators need to know how the design fails. They establish opportunities for reuse, however, rather than documenting actual movements of packages through shops and homes. Two containers that perform equally well in a mechanical test might end up in very different patterns of use if one is immediately recognisable at a collection point and the other looks like ordinary household packaging.

B. Cleaning illustrates the importance of operating conditions. One washing machine uses a similar amount of water whether a rack is one-quarter full or nearly full. A low return rate can therefore lead to cycles with partly loaded machines, making washing less efficient per container. Operators can wait until there are enough items, but they need sufficient space to hold the returns hygienically while new packages continue to leave the shop. The frequency of returns can thus affect the size of a storage area and the timing of deliveries.

C. A deposit is one way to encourage customers to bring packs back. It may cover part of the cost of a lost container. However, two stores in a trial charged identical deposits and recorded different patterns. One accepted containers during all opening hours and promptly carried the payment to a customer's next purchase. The other accepted them at a separate counter that closed earlier. The second store had more losses, even though the headline deposit was the same. The deposit was a feature of a process whose different parts affected what people did.

D. Clear collection arrangements should be treated as part of the product. A distinctive label can help someone identify which of several similar containers has to be returned. A customer may also need to know whether the lid is required and if a different branch will accept the return. Confusion creates delays whose effects show up only much later as losses. Another source of practical friction is distance. Placing a collection point on a route a customer already uses may avoid a dedicated journey.

E. Transport is not just a question of the weight of a container. A central store in one city received stock on a regular short route and returned empty packs on the same vehicle. A suburban retailer had a dispersed service area. It used delivery vans to pick up returns on their usual delivery days, but coverage was less frequent and some packs stayed with customers longer than expected. The same durable package can perform quite differently in two cities, or in two parts of one city, because it belongs to different networks.

F. Single-use packages vary too. A light package designed around an established recycling route may perform differently from one made of layered materials that cannot be separated locally. This is another reason to compare systems against the same function before making a broad claim about materials. Comparative studies should specify the amount of product protected and the length of time it remains usable. An apparently efficient package offers little benefit if changing it leads to the product going to waste before consumption.

G. Companies can make comparisons more useful by publishing their assumptions and operating figures. A discussion based on measured returns, completed washes, transport arrangements and losses lets other organisations see what would have to change in a new setting. Such disclosure is more demanding than printing the word durable on a package. It also gives designers a clearer view of which decisions, from a label to the layout of a distribution route, are likely to matter.
`),
];

export const paper02: Paper = {
  listening, reading,
  writing: [
    {
      title: "Journeys to a city centre",
      task: "The table shows the number of weekday journeys to a city centre, by four forms of transport, in 2010, 2015 and 2025. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
      visual: { label: "Average weekday journeys (thousands)", columns: ["Mode", "2010", "2015", "2025"], rows: [["Car", "58", "54", "37"], ["Bus", "27", "34", "39"], ["Rail", "18", "22", "32"], ["Bicycle", "7", "12", "21"]] },
      guidance: "Note the contrasting movement of private cars and the three other modes, then compare the rankings in the first and last years.",
    },
    {
      title: "Designing better public services",
      task: "Some people think that governments should provide most public services online. Others think people should still have access to face-to-face services. Discuss both views and give your own opinion. Give reasons for your answer and include any relevant examples.",
      guidance: "Compare the convenience and administrative costs of digital services with the practical reasons some people use a staffed service.",
    },
  ],
  speaking: {
    intro: ["How do you usually get around your town?", "What is your favourite part of your neighbourhood?", "Do you spend much time in public buildings?", "What makes it easy for you to get to a new place?", "Has transport in your area changed recently?"],
    cue: "Describe a public place you have enjoyed visiting.",
    points: ["where the place is", "when you went there", "what you did there", "and explain why you enjoyed visiting it"],
    followUp: "Would you bring other people to the same place?",
    discussion: ["What features make a public space accessible?", "Should local authorities charge for using public facilities?", "How can transport shape the way people use their city?", "What should planners do when different groups want different things from a place?", "How can a city evaluate whether a new public space has been successful?"],
  },
};
