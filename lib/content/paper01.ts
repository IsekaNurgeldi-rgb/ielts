import { group } from "./build";
import type { Paper } from "../question";

const listening = [
group("Joining the tool library", 1, `
form|Applicant’s surname|reed|She spells the surname R-E-E-D.||1,0
form|Preferred branch|northgate|She chooses Northgate for its later opening.||1,0
table|Refundable deposit in pounds|20|The twenty pounds are refunded after membership ends.||0,1
note|Latest weekday collection time|7 pm~7 p.m.|Collections finish at seven in the evening.||2,1
mc|Which document must the applicant bring?|B|The library asks for photo ID and accepts a passport.|Bank statement~Passport~Utility bill
match|The power drill is loaned with which item?|C|A spare battery is included with the drill.|Protective gloves~Instruction booklet~Spare battery
match|What comes with the ladder?|A|Gloves are provided with ladders.|Protective gloves~Instruction booklet~Spare battery
short|How many days is the standard loan?|7|The usual loan period is seven days.||0,1
sentence|Members can renew a loan by sending an ___.|email|Renewal requests are accepted by email if nobody has reserved the item.||1,0
note|Recommended first workshop|wood care|The assistant suggests Wood Care before the floor repair class.||2,0
`, [
"A: Good morning, city tool library. This is Daniel speaking. How can I help?",
"B: Hello. I've just moved to the area, and I'd like to borrow some tools to put together a second-hand bookshelf. Do I need to pay every time I borrow something?",
"A: You join the library first, and standard loans are included. I can start the registration now if you like. What is your name?",
"B: Jasmine Reed. The last name is Reed, R E E D. People often write it like the colour, but the middle two letters are both E.",
"A: Thank you. There are two branches convenient for your postcode. Market Street is closest to the station, but the Northgate branch stays open later.",
"B: I work near the station, but I finish after six, so Northgate would be better. Could you put that as my preferred branch?",
"A: Of course. The membership fee is twelve pounds for the year. There is also a twenty pound deposit. You get the twenty back when you end your membership, provided all your tools have been returned.",
"B: Right. I may come on a Wednesday after work. What's the latest I can pick something up?",
"A: The desk is staffed until seven in the evening on weekdays. The building stays open until eight, but we stop issuing tools an hour before that.",
"B: Is there anything I should bring the first time? I can print a bank statement or a utility bill.",
"A: We don't need either of those. We do need photo identification, so bring a passport if you have one. A driving licence is also fine, but an ordinary bank card won't work.",
"B: Fine. I might need a drill and a ladder. Do I have to get the accessories separately?",
"A: Our drills have a charger and a spare battery in the case. Take both batteries with you, even if you think you'll only need one. For ladders, we lend protective gloves as part of the kit. There's an instruction booklet for our paint sprayers, but not for the ladder.",
"B: How long can I keep the equipment? My lease starts on a Monday, but I might not be able to work until the weekend.",
"A: A standard loan runs for seven days, including weekends. Some specialist machines are only lent for two days. The items you mentioned are both standard loans.",
"B: And if I need longer?",
"A: Send an email before the end of the loan. We can renew it unless someone else has reserved the same item. You don't need to ring the desk or come in.",
"B: I saw there were workshops. I've never done much more than change a light bulb.",
"A: I would start with Wood Care. It's practical, and you learn how to check what sort of finish a piece of furniture has. There's a floor repair class too, but I'd take that after you know the basics.",
"B: That sounds good. Thanks for explaining.",
]),
group("An orientation at Riverside Hall", 11, `
map|Archives|B|The archives are in the middle room on the western side.|A~B~C~D| |NORTH ↑~A · courtyard · D~B · courtyard · E~C · entrance · F
map|Repair studio|E|It is opposite Archives across the courtyard.|B~D~E~F| |NORTH ↑~A · courtyard · D~B · courtyard · E~C · entrance · F
map|Accessible toilets|F|The first room on the right from the entrance is F.|A~C~D~F| |NORTH ↑~A · courtyard · D~B · courtyard · E~C · entrance · F
mc|What can visitors do at the central desk?|A|The desk issues temporary room passes.|Collect a room pass~Return library books~Borrow repair tools
multi|Which TWO services are offered on Saturdays?|A~D|Both the print clinic and the guided archive tour run on Saturdays.|Print clinic~Language exchange~Children’s ceramics~Guided archive tour~Public lecture
note|Quiet room closes at ___ on weekdays.|5 pm~5 p.m.|The quiet room closes at five, an hour before the hall.||2,1
diagram|Shelf where visitors leave returned headsets|B|The returns shelf is the middle one.|Top~Middle~Bottom| |A · Top shelf~B · Middle shelf~C · Bottom shelf
mc|How are evening classes announced?|C|The newsletter is the only place with the complete timetable.|Window posters~Local newspaper~Email newsletter
short|What is the annual community event called?|open bench|The event is called Open Bench.||2,0
`, [
"Welcome to Riverside Hall. In its first life this building held a municipal workshop. We're now a shared space for study, repair, and local history. I'll describe the plan before we go inside, because the signs in the older wing can be easy to miss.",
"Imagine standing in the south entrance with the courtyard ahead of you. There are three rooms on either side. The archives are halfway up the west side, in the middle of the three rooms on your left. The first room on that side is an exhibition room. Its door is sometimes open, so don't mistake it for the archives.",
"The repair studio is immediately opposite the archives, across the courtyard. It has large doors because we occasionally move furniture into the room. The accessible toilets are the first door on your right when you enter, before you reach the studio.",
"The central desk stands just inside the entrance. If you're attending an event in a study room, show your booking on your phone and they'll issue a temporary room pass. Books should be taken back to the shelves where you found them; the desk is not a library counter. Tools are signed out inside the repair studio.",
"A few people have asked about Saturdays. The print clinic is open from ten until noon. You can bring a new design or ask the volunteer to help you prepare an old photograph for printing. There's also a guided tour of the archives every Saturday afternoon. Language exchange is on Mondays, children's ceramics is on Wednesdays, and the regular public lecture is on the last Thursday of each month.",
"During the week the main hall stays open until six, but the quiet room closes at five so staff have time to reset its tables. There are benches in the courtyard if you want to wait for someone after that. Please keep conversations inside the quiet room to a minimum.",
"If you've borrowed a headset from the audio display, place it on the middle shelf beside the exit. The top shelf is storage; the bottom one is for deliveries. We sanitise and charge the headsets after each use. There's no need to bring them back to the room you started in.",
"We run several short evening classes in the spring. The posters in the windows show a few examples and the local paper generally prints one feature. The only place with the complete evening timetable is our email newsletter. Ask at the desk if you'd like to subscribe.",
"Finally, in September we hold our annual event, Open Bench. Local groups bring work in progress, and visitors can watch or try a short activity. You don't need a pass for that day, and it is suitable even if you've never worked with any of the tools before. We'll start the tour at the exhibition room.",
]),
group("Planning a student survey", 21, `
mc|What is the students’ central research question?|B|They agree to study which factors affect route choice.|How many cycle lanes exist~What shapes students’ route choices~Which bikes students purchase
mc|Why is their original sample problematic?|C|The club would overrepresent confident and frequent cyclists.|It is too old~It includes non-students~It overrepresents confident riders
match|Student union|A|The union will circulate the invitation.|Distribution~Pilot interviews~Data cleaning
match|Research assistant|C|The assistant checks duplicate and incomplete entries.|Distribution~Pilot interviews~Data cleaning
match|Course tutor|B|The tutor observes the first set of pilot interviews.|Distribution~Pilot interviews~Data cleaning
summary|Routes will be compared using weekly ___ counts.|traffic|Traffic counts will be used as an external comparison.||1,0
table|The survey will stay open for ___ days.|10|They settle on ten days.||0,1
mc|Why will the survey avoid asking for home addresses?|A|They want to protect the privacy of participants.|To protect privacy~To shorten travel time~To match a council template
sentence|People can indicate a route by selecting a broad ___.|district|The survey asks for a broad district rather than a precise location.||1,0
short|What format will the team use to report open comments?|themes|Comments will be grouped into themes.||1,0
`, [
"A: Have you got a minute to go through the survey plan? I want to send it to Dr Shah this afternoon.",
"B: Yes. I read the draft, and I think our question is still too broad. We were counting the cycle lanes, asking what bicycles people bought, and trying to explain why students used particular routes.",
"A: You're right. Let's focus on what shapes students' route choices. We can describe the lanes briefly in the introduction, but a full inventory would be a separate project.",
"B: Agreed. And the first draft says we'll recruit from the cycling club. I know most of the members, and they're confident riders who go out every week. We would miss occasional riders and people who usually take the bus.",
"A: The students' union can circulate an invitation in its weekly digest. That would get us a mixture of commuters, including students who changed how they travel because of a difficult route.",
"B: What do we ask the research assistant to do? I thought she could run the interviews.",
"A: She has experience with the survey platform, so I'd give her data cleaning. She can check for duplicate entries and remove responses with nearly everything missing. Dr Shah offered to observe the first pilot interviews and tell us if our wording pushes people towards a particular answer.",
"B: Good. On the maps, you suggested comparing each route by distance. Is there a way to tell whether it's a busy route?",
"A: The council publishes weekly traffic counts. We can compare those with the routes in the survey. They won't tell us exactly what it was like at the time an individual cycled, but they'll give us a useful outside measure.",
"B: How long will submissions stay open? There aren't many lectures in the middle of next week.",
"A: Let's make it ten days, which gets us two weekends. Seven was too short last time, and two weeks would leave us very little time for the report.",
"B: One other issue. The draft asks for a home address. We wanted to draw each trip as a line across town, but addresses can identify people, and we don't need that level of detail.",
"A: Exactly. Ask students to select a broad district at the start and the end of a route. That way we can estimate the direction people travel while protecting their privacy.",
"B: For open comments, I was thinking of putting the longest ones in the report.",
"A: I'd group them into themes first. If several people describe the same difficulty, show that pattern. Include a short quotation only if it illustrates the point and no one could recognise the person from it.",
"B: All right. I'll update the draft before lunch.",
]),
group("The science of keeping seeds", 31, `
note|Most dry-storable seeds first need a controlled reduction in ___.|moisture|Drying lowers seed moisture first.||1,0
flow|After drying, place the sample in sealed ___.|containers|The lined containers prevent moisture from returning.||1,0
table|Example long-term storage temperature, in degrees Celsius|−18~-18|The long-term room is kept at minus eighteen.||0,1
sentence|A duplicate collection is held in a second ___.|location|A second site reduces the risk of losing all copies.||1,0
summary|To check viability, staff record ___.|germination|Germination is monitored in periodic tests.||1,0
mc|What is the main limitation of conventional cold storage?|B|The difficulties occur with seeds that cannot survive drying.|It damages every crop~Some seeds cannot be dried~Samples cannot be duplicated
diagram|Which stage checks the plants before samples are recollected?|C|The observation stage checks plant health before harvest.|Sowing~Pollination~Observation~Harvest| |A Sowing → B Pollination → C Observation → D Harvest
short|What technique is mentioned for very sensitive tissues?|cryopreservation|Sensitive tissues can sometimes be stored using cryopreservation.||1,0
mc|Why are detailed records important when sharing samples?|C|Researchers must understand the sample’s history before using it.|To prove a high yield~To assign a retail price~To interpret a sample responsibly
note|The long-term aim is to support crop ___.|diversity|The lecture closes by identifying crop diversity as the aim.||1,0
`, [
"Today we'll look at how a seed collection can remain useful for decades. A seed bank receives material from farms, research stations and plant surveys. A seed arriving in the post is not usually ready to enter cold storage. It is first checked for insects, sorted, and linked to the notes made by the collector.",
"Most of the seeds in a conventional bank can tolerate drying. The first preservation stage is a controlled reduction in moisture. The air around the sample is kept at a steady humidity so that seeds dry gradually. If the room were too warm or the drying too fast, the resulting sample might perform poorly in a later test.",
"After drying, the sample goes into sealed containers. Many banks use laminated packets, because the layers keep moisture from entering again. Each packet receives an identifier before it is placed on a shelf. The label must survive the same conditions as the seeds.",
"A long-term storage room is commonly kept at minus eighteen degrees Celsius. The cool temperature slows the changes that would otherwise reduce the life of the sample. A working collection used weekly may be kept separately so the long-term packets do not have to be warmed and cooled each time a visitor needs a sample.",
"A duplicate collection is held in a second location. This does not require every office to have its own cold room. Two institutions can agree to hold duplicates for each other. The benefit is that a flood or a broken cooling system in one place won't destroy every copy.",
"Staff periodically open a small sample. They record germination, which is the proportion that begins to grow under defined conditions. Results from tests at different dates allow staff to decide when to grow a replacement generation. They also check whether the test itself differed in temperature or light.",
"Conventional storage has limits. Some seeds cannot tolerate drying, and there is little point lowering the temperature if the tissue has already been damaged. For material that can be grown again, staff sow the remaining seed, arrange pollination, observe the health of the plants, and harvest fresh seed. The observation stage is crucial: an unhealthy batch could produce a misleading replacement.",
"For plants with very sensitive tissues, another possibility is cryopreservation. Scientists may preserve a small piece of tissue at very low temperatures and later try to regenerate a plant. This requires specialist facilities and does not work equally well for every species.",
"When a packet is shared, the accompanying records tell the researcher where the material came from, when it was last grown, and what treatment it has received. Without that history, a result could be attributed to a plant variety when it was actually caused by storage or by differences in the collection site.",
"The aim, in the long run, is to support crop diversity. No single collection can do this alone. Shared procedures and good records make it possible for different organisations to contribute to a long-term effort.",
]),
];

const reading = [
group("The quiet infrastructure of urban trees", 1, `
tf|The city’s early pavement design assumed tree roots would remain near the trunk.|True|Paragraph A says roots were expected to remain in the small visible opening.
tf|The original city plan required inspectors to measure canopy shade.|False|Paragraph B says inspectors counted planted trees and did not measure shade.
tf|The author gives the average age of the trees surveyed in Mill Lane.|Not Given|The text describes the lane and survival counts but does not report an average age.
tf|Road runoff can benefit some urban trees.|True|Paragraph C explains that suitable runoff can supplement irrigation.
info|A trial where identical planting numbers led to different outcomes|D|Paragraph D compares the older pits and connected trenches.|A~B~C~D~E~F~G
info|A contractual change that moved responsibility beyond installation|F|Paragraph F discusses the new three-year maintenance clause.|A~B~C~D~E~F~G
info|A warning about how a citywide performance target could mislead|G|Paragraph G contrasts aggregate targets and conditions on individual streets.|A~B~C~D~E~F~G
sentence|Paving can be supported by a system of structural ___.|cells|Paragraph C names structural cells as the supports.||1,0
note|Salt exposure is checked near roads treated during ___.|winter|Paragraph C links the risk to winter road salting.||1,0
short|What device logged summer temperature in Mill Lane?|sensors~temperature sensors|Paragraph D identifies sensors.||2,0
table|The university team observed a difference after ___ summers.|3|Paragraph D reports the measurement after three summers.||0,1
mc|Why did the researchers compare streets with similar orientation?|B|They wanted to limit differences in sunlight exposure.|To match parking regulations~To reduce differences in sunlight~To compare repair costs
mc|What is the main argument of the passage?|C|The author argues for evaluating soil, maintenance and neighbourhood outcomes together.|Street trees mainly have decorative value~Canopy targets are sufficient~Planting needs to be treated as infrastructure
`, `
A. For much of the twentieth century, street trees were treated as objects placed into a completed road design. Engineers specified the width of the carriageway, the position of drains and the course of telephone cables. A landscape team then selected places where a square could be left in the pavement. The arrangement assumed that a tree's roots would remain near its trunk, in or below that small opening. A water pipe was mapped as a line extending from one site to another, but the tree was drawn as a dot. That difference in representation helped determine how much working space each was allowed. Plans travelled between departments, and the department that received a copy rarely saw the assumptions behind its symbols. Someone opening a trench several years later could identify a cable on the drawing and still fail to know where the roots had spread. The problem became particularly visible when existing trees were damaged by repairs that, on the plan itself, appeared to be taking place at a safe distance.

B. The budgets of early municipal planting programmes reinforced this view. A tree was paid for when it was put into the ground. Inspectors counted the new trees and checked that the guards were straight; they did not measure canopy shade. The contractor could meet every requirement even when summer heat and compacted soil later reduced the tree's growth. A resident experiencing a hotter pavement might therefore live on a street that had met all its planting targets. The problem was partly technical, but it was also a matter of what the city chose to observe.

C. Newer schemes sometimes use structural cells. These load-bearing frames support paving while allowing soil to occupy space below it without being continually compacted by traffic. A trench can connect several trees to this soil and, in suitable places, accept road runoff. Rain collected from the road can supplement irrigation. The runoff is rarely directed into the trench without a design review. On streets treated with salt in winter, water quality needs particular attention; and on streets used by heavy vehicles, the concentration of certain pollutants may also matter. The goal is to connect a water source to the root system while managing what the water carries.

D. A university team studying Mill Lane compared older tree pits with connected trenches in streets of similar orientation, limiting differences in exposure to sunlight. The two groups started with the same number of trees. After three summers, more of the trench trees were alive, and their canopies covered a larger part of the pavement. Sensors placed at a regular height recorded a smaller afternoon temperature rise under those canopies. The study could not show that trenches would work in every neighbourhood, but it demonstrated why a count made on planting day could be a poor indicator of later performance.

E. More soil is not automatically better soil. On one construction site, material that looked dark on delivery contained fragments of plaster and set almost as hard as the pavement around it. In another, a highly organic mix lost volume as it decomposed, leaving a shallow depression at the kerb. Such cases have encouraged cities to test soil for how it drains, how it settles and how much air it retains after repeated wetting. The tests add work to procurement, although valuable information often arrives before the least reversible parts of construction have taken place.

F. Responsibility for these systems is changing too. A new three-year maintenance clause asks contractors to record irrigation, inspect drainage and replace failures before handing the site back. Local residents have sometimes volunteered observations, such as an inlet blocking with leaves, but the arrangement does not transfer maintenance to volunteers. Responsibility remains with the contractor until the handover. Clear duties help a city distinguish a design problem from simple neglect.

G. The most visible ambition remains the amount of canopy a city can map from the air. That number is informative, but a citywide increase could conceal almost no change along a street used every day by children walking to school. Some researchers therefore recommend publishing neighbourhood-level measurements of shade and survival alongside the aggregate figure. Planting can then be judged like other infrastructure: by the support it receives and by the changes people experience where they actually travel.
`),
group("What repair cafés keep in circulation", 14, `
headings|Choose the heading for Paragraph A.|C|Paragraph A introduces diagnosis as the immediate activity.|Counting carbon~Limits of safety~A place to diagnose faults~Skills across generations~Parts and cooperation~Institutional changes
headings|Choose the heading for Paragraph B.|B|Paragraph B explains safety boundaries.|Counting carbon~Limits of safety~A place to diagnose faults~Skills across generations~Parts and cooperation~Institutional changes
headings|Choose the heading for Paragraph C.|D|Paragraph C examines how skills flow among age groups.|Counting carbon~Limits of safety~A place to diagnose faults~Skills across generations~Parts and cooperation~Institutional changes
headings|Choose the heading for Paragraph D.|E|Paragraph D is about finding and sharing replacement parts.|Counting carbon~Limits of safety~A place to diagnose faults~Skills across generations~Parts and cooperation~Institutional changes
headings|Choose the heading for Paragraph E.|A|Paragraph E examines the difficulties of measuring carbon savings.|Counting carbon~Limits of safety~A place to diagnose faults~Skills across generations~Parts and cooperation~Institutional changes
headings|Choose the heading for Paragraph G.|F|Paragraph G describes regulatory and design developments.|Counting carbon~Limits of safety~A place to diagnose faults~Skills across generations~Parts and cooperation~Institutional changes
features|Which object is used to illustrate a temporary repair?|C|The radio works after a borrowed knob is fitted.|Vacuum cleaner~Cordless drill~Radio~Fan
features|Which object is used to demonstrate reduced airflow?|D|The fan is used in the airflow demonstration.|Vacuum cleaner~Cordless drill~Radio~Fan
sentence|Before opening an unfamiliar object, volunteers often look for a service ___.|manual|Paragraph B describes checking the service manual.||1,0
summary|A shared stock reduced idle ___ in the joint trial.|inventory|The shared stocks reduced idle inventory.||1,0
short|What did visitors report after a follow-up interval?|outcomes~repair outcomes|The researchers asked visitors to report repair outcomes.||2,0
mc|Why might reported carbon savings be overstated?|A|Some people would not have bought a new object anyway.|Some owners would not have replaced the item~New items cannot be weighed~All repairs use new parts
mc|What does the author see as a lasting contribution of repair cafés?|B|They document common problems and teach diagnostic skills.|They eliminate all obsolete designs~They build skills and make faults visible~They replace formal training
`, `
A. On a Saturday morning, volunteers open a long table to visitors carrying domestic objects that have stopped working. The event is called a repair café, but its first service is often diagnosis. A vacuum cleaner that seems to need a new motor may simply have a blocked filter, while a cordless drill may have a battery fault that cannot be put right that morning. The tables do not reproduce the sequence of a commercial workshop. A visitor may pass a screwdriver to the volunteer, hold a torch, or actually perform a simple inspection while someone explains what to look for. Because the broken object belongs to the person who brought it, decisions about a repair are discussed openly. The owner's account is sometimes the only clue to a fault that disappears as soon as the machine cools. Nobody is promised a successful repair. Everyone can expect to learn a little more about what has failed, and the queue is organised to give each owner time to discuss what happened before the object stopped working.

B. The volunteers work within safety boundaries. They often consult a service manual before opening an unfamiliar model, and some categories of equipment are referred to qualified specialists. The group does not want a quick fix to leave an owner with a greater risk of injury. In a typical demonstration, a volunteer may use a disconnected fan to show how dust collects around an air intake and reduces airflow. Afterwards the owner is able to maintain the machine without repeating the electrical work or relying on an online video made for a slightly different model.

C. Observers once described the movement as older people passing practical knowledge to younger people. That description fits some encounters and misses others. A retired mechanic may identify a loose fitting, while a younger visitor finds an archived diagram or measures an unusual component. Children sometimes notice that two similar objects are clipped together in different ways. What travels between generations is a set of approaches to unfamiliar things: notice how they are assembled, look for the least intrusive test, and make a note of what happens. Age is less predictive of the role a person plays than the experience that a particular problem happens to require.

D. A persistent obstacle is replacement parts. A radio can sometimes be used after fitting a borrowed knob temporarily, but a missing switch of an unusual size is less easy to improvise. In one trial several groups shared a small stock and published a list of parts before their meetings. The collaboration reduced idle inventory because groups no longer kept identical packets of rarely used pieces in separate cupboards. It also reduced the number of visits needed to complete a repair. A volunteer could see whether a part was already available before asking an owner to return the following month.

E. Attempts to calculate the climate benefits require care. A popular shortcut multiplies the number of repaired items by the estimated emissions from manufacturing equivalent new items. That method assumes each repair substitutes for a new purchase, yet some owners would have kept using a borrowed object or bought a used one instead. It also says little about how long the repair lasts. Researchers in one city asked visitors to report repair outcomes after a follow-up interval and compared them with the owners' original plans. The resulting estimates were less impressive but reflected a broader range of decisions.

F. Attendance statistics create another uncertainty. People who can carry an appliance across town on a Saturday are not representative of all owners. Some work shifts, care for relatives or cannot safely move heavy equipment. A successful session can therefore reveal something about the people who attend without revealing the scale of demand in the whole area. Several groups have moved occasional events into neighbourhood libraries or arranged appointments with community centres. Their changes make it easier to test whether travel and opening hours mattered.

G. Regulation and design are beginning to change the context in which cafés work. When makers supply parts and manuals to professional repairers, some jobs can move from a volunteer table to a commercial workshop. Designers can also use records of common faults to improve later models. These developments need not make repair cafés obsolete. Their lasting contribution may be to teach a way of diagnosing problems and to provide evidence of faults that would otherwise remain invisible once an object had been discarded.
`),
group("When a forecast becomes a public decision", 27, `
yn|The author argues that probabilistic forecasts are inherently useless to local authorities.|No|The author argues for linking probabilities to decisions.
yn|The author believes warning systems should be assessed by what people can do with them.|Yes|The argument explicitly favours evaluation of feasible responses.
yn|The author prefers text alerts to radio announcements in rural districts.|Not Given|The examples mention channels without a preference for rural districts.
yn|The author says publishing a chance of flooding automatically transfers legal responsibility.|No|The passage distinguishes communicating risk from assigning legal responsibility.
yn|The author thinks allocating warning resources can expose existing inequalities.|Yes|Paragraph E describes how response costs expose unequal options.
info|An example involving a tunnel closure|B|Paragraph B describes the tunnel threshold.|A~B~C~D~E~F~G
info|A trial of two different message formats|D|Paragraph D compares two public messages.|A~B~C~D~E~F~G
info|A distinction between a weather threshold and an action threshold|C|Paragraph C explains that one forecast can lead to different actions.|A~B~C~D~E~F~G
endings|A warning that arrives too late can prevent people from…|A|Paragraph B explains that the bus operator cannot alter an already deployed route.|changing an existing travel plan~improving model resolution~setting aside forecast data
endings|An advance agreement can help neighbouring offices…|C|The agreement in Paragraph F coordinates decisions and wording.|cancel permanent infrastructure~abandon local judgement~coordinate their public messages
summary|The forecast bureau recorded how long ___ took rather than only counting delivery.|acknowledgement~acknowledgment|Paragraph D identifies acknowledgement time as the additional measure.||1,0
sentence|The school’s response depended on buses and staff ___ being available.|cover|Paragraph E mentions staff cover alongside buses.||1,0
mc|What is the purpose of the river example in Paragraph C?|B|It illustrates why action thresholds differ under the same forecast.|To dispute river gauges~To distinguish decision costs~To favour a national threshold
mc|What does the closing paragraph recommend?|C|It recommends evaluating the chain from prediction through action.|Forecast publication should stop~Only missed events should be counted~Assess warnings from prediction to response
`, `
A. An accurate forecast can still be the beginning of a poor public decision. A bulletin that gives the probability of a river exceeding a particular level may be scientifically useful, but it cannot identify on its own which roads should close or whether a school should send pupils home. These are decisions involving time, resources and responsibility. Local authorities make better use of probabilistic forecasts when they discuss in advance what the available choices are. Publishing a chance of flooding communicates risk; it does not automatically determine who is legally responsible for an outcome.

B. Consider an authority responsible for a road tunnel. Its engineers can close the tunnel before water reaches the lower carriageway, but the closure involves more than a button. Staff need to reach both entrances, drivers must be directed towards another crossing, and the bus operator may need to rearrange a route. When a warning arrives after buses have already been deployed, there might be too little time to make that change. Conversely, closing repeatedly when the conditions do not materialise can disrupt access to work and erode confidence in future notices. The forecast must be read in light of both possibilities. A decision taken before commuters leave home can be put onto public signs and journey planners. The same decision made twenty minutes later may have to be relayed by staff standing beside the diversion. In accounts prepared after an incident, both decisions might be recorded simply as a closure. To compare performance, investigators need the sequence of steps and the time available for each of them.

C. Distinguishing a weather threshold from an action threshold helps make the situation clearer. Suppose a river has a one-in-five chance of exceeding a defined level. A maintenance team can clear leaves from a drain at low cost and may do so at that probability. Moving all the residents of a care facility is expensive, tiring and risky in itself, so its managers may require additional evidence before acting. The water level mentioned by the forecast is identical in both cases. The difference is in the costs of taking action, the consequences of delay and the practical alternatives available to each organisation.

D. Forecast bureaus are experimenting with how best to communicate such distinctions. A trial used two messages reporting precisely the same probability. The first message led with the estimate, followed by advice about the location. The second led with the action requested and explained the estimate underneath. The bureau recorded how long acknowledgement took, rather than only counting whether a message was delivered. It also asked recipients to describe the decision they would take. The findings were specific to the organisations in the trial, but the method suggested a way of studying more than delivery statistics.

E. These comparisons expose unequal options. A small school may be able to change its plans only if buses and staff cover are available. A larger institution may have spare rooms, transport contracts and employees who can be reassigned. Telling both schools to take the same steps does not equalise their opportunity to respond. It can even hide the places where additional resources would have the greatest effect. Evaluating warnings only against the accuracy of the prediction misses this part of the problem. A public warning should also be assessed by what its recipients are realistically able to do with it.

F. Communication becomes harder where boundaries meet. Neighbouring authorities may use the same transport network but publish advice through different channels. If one office announces a route is closed while another treats it as open, travellers can lose the ability to plan. An advance agreement can specify who confirms a closure and how both offices will coordinate their public messages. The agreement does not have to remove local judgement. It makes clear how differing pieces of information will reach the people who need to act on them.

G. No measure can capture every aspect of performance. Counting successful predictions is important, but so is counting the time between a decision and a useful action. A missed event and an unnecessary disruption also need to be studied in context, because the error costs are not evenly distributed. The most informative evaluation follows the whole chain from prediction through to response, including which people understood the warning, what choices they had, and how those choices changed what happened next.
`),
];

export const paper01: Paper = {
  listening, reading,
  writing: [
    {
      title: "Library use across four years",
      task: "The table shows the percentages of residents who used three services at a city library in 2016, 2019, 2022 and 2025. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
      visual: { label: "Residents using each library service (%)", columns: ["Service", "2016", "2019", "2022", "2025"], rows: [["Print borrowing", "62", "58", "46", "49"], ["Digital borrowing", "16", "24", "43", "55"], ["Study spaces", "28", "33", "35", "44"]] },
      guidance: "Identify the overall reversal between print and digital borrowing, then group the data so readers can follow the changes without a year-by-year list.",
    },
    {
      title: "The place of practical skills",
      task: "Some people believe schools should give practical skills, such as cooking or basic repairs, the same importance as academic subjects. Others argue that there is not enough time in the school day for this. Discuss both views and give your own opinion. Give reasons for your answer and include relevant examples from your knowledge or experience.",
      guidance: "Cover both views, state your position, and explain how one proposed school timetable might work in practice.",
    },
  ],
  speaking: {
    intro: ["Do you often use a public library or a shared study space?", "What do you like about your usual place to study?", "Have your study habits changed over the last few years?", "Do you prefer working on your own or with other people?", "What would make your neighbourhood a better place to learn?"],
    cue: "Describe a practical skill you would like to learn.",
    points: ["what the skill is", "where you might learn it", "how long you think it would take", "and explain why you would like to learn it"],
    followUp: "Would you prefer to learn this skill with a friend?",
    discussion: ["Why do some people learn better by doing something themselves?", "What practical skills should schools prioritise?", "Can online lessons fully replace hands-on instruction?", "How could cities make adult education available to more people?", "What role should employers play in teaching basic skills?"],
  },
};
