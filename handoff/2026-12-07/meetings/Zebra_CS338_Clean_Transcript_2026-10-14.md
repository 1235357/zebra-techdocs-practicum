# Zebra CS338 Clean Meeting Transcript

本文件是完整英文会议转录清理版，用于按发言顺序复盘会议。正文保留各方的观点、提问、条件、举例、承诺边界与未完成句；并非会议摘要，也没有将后续解释或官网研究补进原话。

- 整理日期：2026-10-14。原始转录文本本身未单独注明会议日期。
- 原始文件：`Pasted text(4).txt`。
- 原文时间标签范围：00:26–46:46；没有补写 00:00–00:25 的内容。
- 原文共有 335 个带说话人与时间标签的文本块；合并重叠及重复后，本版保留 225 个清理后发言块。文本块数量不等于真实口头轮次数。
- 发言人：Catherine Wei（会中称 Kathy）、Rajarshi Chatterjee（会中称 Raj）、Zhentong Ye、Yuxuan Jin、Run Hu。姓名采用原始说话人标签；未确认其他人的身份。

## 阅读与编辑说明

1. 保留英文原话的语义和口语风格，仅轻度处理语法、标点、无实义停顿及明显口吃。短回应、录音和网络问题仍保留。
2. 约 12:26 起有大量同一句的两份 ASR 结果，且有较长文本块提前包含后续句子的情况。本版逐段核对、合并，保留不同副本中的实质性补充，不把重复文字当成重复发言。
3. 时间均沿用原始文本标签，没有音频校时。时间范围表示被合并片段的标签范围，不是经测量的发言起止时间；时间范围之间可能重叠。主要按可用时间标签顺排，具体异常见附录。
4. `TechDocs` 等明确术语统一拼写；不能可靠恢复的文字标为 `[unclear in transcript: …]`，必要时保留原始词或两种转录版本。方括号内容是编辑说明，不是发言人的原话。“Unclear”仅指所提供文字不清楚，不表示重新听过录音。
5. 没有把早期建议改写成最终要求，也没有把条件性提议改成已确定安排。特别是 RAG、部署、论坛数据导出、实习假设及客户回复频率，都保留在各自发言位置。
6. 本文件只依据所提供的文字，不校验实际录音、屏幕共享画面或网站现状。

## 导航

- [00:26 开场、出席与录音](#opening)
- [04:09 团队资料与沟通渠道](#communication)
- [08:42 课程项目定位与双方责任](#roles)
- [11:25 启动录音与项目背景](#background)
- [14:32 两类问题与期望交付物](#problems)
- [19:02 资料来源与视频加分方向](#sources-video)
- [21:21 确认评估优先级与实验思路](#evaluation)
- [27:51 评估方式与论坛示例](#examples)
- [31:37 实验设计、RAG 与数据获取](#data-methods)
- [35:31 沟通方式与每周投入边界](#cadence)
- [39:41 下一步计划与会议安排](#next-steps)
- [41:29 产品范围与数据边界](#scope)
- [42:49 团队确认与样本数量讨论](#samples)
- [46:18 工作时间与结束](#closing)
- [附录：时间与编辑记录](#editorial-notes)

<a id="opening"></a>

## 00:26 开场、出席与录音

**00:26 | Catherine Wei (Kathy)**

Hello, can anyone hear me? I don't seem to hear anyone.

**00:39 | Zhentong Ye**

Oh, yeah, we can hear you.

**00:42 | Catherine Wei (Kathy)**

Oh, great. Okay, thank you. I wasn't sure if my microphone was working or not. I guess we'll give it a few more minutes for everyone to join. I'm not sure if you can tell if all the students have joined yet.

**01:10 | Run Hu**

Thank you.

**01:12 | Zhentong Ye**

Shall we have the recording, or [unclear in transcript: “it may come through”]?

**01:17 | Catherine Wei (Kathy)**

Sure, yeah, we can. Are you aware of everyone who's joined yet? I—

**01:28 | Yuxuan Jin**

I think everyone is here.

**01:30 | Catherine Wei (Kathy)**

—don't seem to hear anyone else. Okay. Hi there.

**01:31 | Zhentong Ye**

[Unclear in transcript: “Move.”]

**01:41 | Catherine Wei (Kathy)**

So I see we have... Correct me if I'm mispronouncing your names. I apologize ahead of time. So I see Zhentong.

**01:52 | Zhentong Ye**

I am.

**01:56 | Catherine Wei (Kathy)**

Hi, and Yuxuan Jin.

**01:56 | Yuxuan Jin**

Hmm.

**02:03 | Catherine Wei (Kathy)**

I think I see Run Hu?

**02:04 | Run Hu**

Yeah.

**02:07 | Catherine Wei (Kathy)**

Okay. I'm not sure if anyone else is on the line. [Unclear in transcript: “I'll be waiting for anyone else.”]

**02:27 | Yuxuan Jin**

No, we don't have to wait.

**02:34 | Catherine Wei (Kathy)**

There was [name unclear in transcript: “wine, Yang”] who was also invited.

**02:43 | Yuxuan Jin**

There's a placeholder. He's using the AI note-taker, so we don't have to wait for him.

**02:46 | Catherine Wei (Kathy)**

Oh, I see. Okay.

**02:50 | Zhentong Ye**

Yeah, [unclear in transcript: “During go to the the course time counseling”]. That's why I proposed we could record first.

**02:55 | Catherine Wei (Kathy)**

I'm sorry, could you repeat that?

**03:03 | Zhentong Ye**

Yeah, it may be due to the course conflict, so [pronoun unclear in transcript: “she”] may not join our conversation in person. Oh, yeah, I—

**03:11 | Catherine Wei (Kathy)**

Is there a better time that we can schedule for everyone to attend, so that he can attend? [Unclear in transcript: “rasheem.”]

**03:15 | Zhentong Ye**

—I think, from my side, the recording is enough. Yeah, he does [unclear in transcript: “his original work”].

**03:19 | Catherine Wei (Kathy)**

I see.

**03:21 | Zhentong Ye**

So we can transcribe everything. We can share the information with him. Actually, the professor asked us to try to talk to our client first, and then everything can go [unclear in transcript: “mostly”], or try to push to another stage.

**03:33 | Zhentong Ye**

Never mind. We are here today to try to gain some more information about the existing program. Shall we start from zero, or have other groups built something that we should continue or build upon?

**03:49 | Catherine Wei (Kathy)**

Yeah, I can give the background. Thanks for going on video, because it helps to put a face to the name. It is nice to have that visual, especially at the—

**04:05 | Zhentong Ye**

Oh, yeah, that's it.

**04:06 | Catherine Wei (Kathy)**

—first meeting.

<a id="communication"></a>

## 04:09 团队资料与沟通渠道

**04:09 | Zhentong Ye**

Oh, yeah, great. And you have received our team profile? I mean that document.

**04:19 | Catherine Wei (Kathy)**

Yes, I did receive the, I guess, proposal that we had sent. So let me share that.

**04:42 | Catherine Wei (Kathy)**

So I'm sharing my screen now. You should be able to see this is the proposal we had sent from the Zebra side, going through the project goal—

**04:54 | Catherine Wei (Kathy)**

—the outputs expected, [unclear in transcript: “this more in depth”]. But this is what you were referring to, right? Was that what you were referring to, or was there another document?

**05:16 | Zhentong Ye**

And then our coordinator, or [unclear in transcript: “single”]... For the future, you may contact our [name not clear] for direct email access. Outside our meeting times, he may be responsible for contacting you, or for any other [unfinished phrase]. So, let me check: [name unclear in transcript: “Yuxiang”], did you share the document with us?

**05:48 | Zhentong Ye**

Or is it my problem that I haven't downloaded it yet? [Unclear in transcript: “Please Mayo check once this document.”]

**05:59 | Catherine Wei (Kathy)**

It looks like there might be a connection problem with [name unclear in transcript: “yoshin”]. I see something spinning.

**06:00 | Zhentong Ye**

Oh, [unclear in transcript: “yzen. Yeah, ldu.”]

**06:11 | Catherine Wei (Kathy)**

Yeah, maybe he was having connectivity issues.

**06:13 | Zhentong Ye**

Oh, that's interesting. He may... Never mind. Can we set up a group for extended communication, or do we have other ways? We are using Teams now. We could have a group and share documents inside, or any problems, questions, or progress.

**06:32 | Catherine Wei (Kathy)**

Yeah, that's a good question. I know we're able to create a channel for internal communication.

**06:44 | Zhentong Ye**

Oh, yeah, great.

**06:47 | Catherine Wei (Kathy)**

I'll have to look into whether I can create a channel for external communication through Teams, like a shared channel. That's something I can look into.

**06:51 | Zhentong Ye**

Okay, yeah.

**06:53 | Catherine Wei (Kathy)**

I'll make a note of that.

**06:57 | Zhentong Ye**

So, from my side, I think we need more documentation. Okay.

**07:00 | Rajarshi Chatterjee (Raj)**

Okay, guys, this is Raj. I just joined. Is there anything I can answer, Kathy, or maybe give a little background?

**07:15 | Catherine Wei (Kathy)**

Yeah, I haven't dived into the background yet. We were just discussing that it sounds like [name unclear in transcript: “yushen”] will be the main point of contact. We were discussing whether we can create a channel to share information or communicate, maybe through Teams.

**07:35 | Catherine Wei (Kathy)**

I know internally we can create a channel, but I'm not sure if we can create one externally. That was something I was going to look into.

**07:43–08:00 | Rajarshi Chatterjee (Raj)**

Yeah, but typically... I don't know if anything that you type, for example, in this chat after the meeting ends, [whether] access to that chat goes away. And onboarding you guys onto Zebra's system will take so long that the project will be over before that.

**08:06 | Rajarshi Chatterjee (Raj)**

On the other hand, if you guys have Slack or something you use, we [unclear in transcript: “cannot connect on that, right?”]. There is nothing stopping us from doing it.

**08:17–08:22 | Rajarshi Chatterjee (Raj)**

Because we are not planning to share any [unclear in transcript: “preparatory information”] on this project anyway, so we could do that, I think. There are public-domain Slack channels, for example, we could use.

**08:23 | Zhentong Ye**

Oh, yeah. I think the main goal today is trying to set up the channels, or some instant communication methods, for more information, so we can share all the progress.

<a id="roles"></a>

## 08:42 课程项目定位与双方责任

**08:42 | Rajarshi Chatterjee (Raj)**

Yeah. Speaking of that, this is the first time we are participating in the [program name transcribed as “lead”; spelling unverified] program. Our understanding is that you guys will work independently, and if you need help on the technical side, you will go to your professor, right?

**08:53 | Rajarshi Chatterjee (Raj)**

Not to us. We are presenting a problem statement to you. We are not even saying you must solve it. It is for your benefit. It's your coursework. You are learning with a real-world problem.

**09:18 | Rajarshi Chatterjee (Raj)**

We will support you however we can, but we are not trying to take your work and productize it or anything like that. We are using it mostly for your learning. Is that fair?

**09:33 | Zhentong Ye**

Yeah, it can be done like this. From our side, it can be a course project or [unclear in transcript: “crosswite”]. We can apply what we have learned so far, then build a product, realize it, build the services, and make the demo.

**09:47 | Zhentong Ye**

So, from our side, we only need to know our client's requirements or what our client wants us to do. For any technical problem, we can discuss it with our professors. If there is anything, you know—

**09:56 | Zhentong Ye**

—resources, or setting up a server for deploying a demo, or DevOps—

**10:02 | Rajarshi Chatterjee (Raj)**

Okay.

**10:03 | Zhentong Ye**

—anything, we will discuss it with our professor first. Anything we need, we discuss with our professor. Our professor says that each week we should have a meeting with our client to share progress, check the requirements, or any modifications.

**10:13–10:35 | Zhentong Ye**

I mean, to check the next step, what we should do. Our product should satisfy you. But I'm glad that you [reference unclear in transcript] don't have to finish everything if the project is somehow too large. And the professor will have a meeting weekly with the groups [transcribed as “your groups”; reference unclear]. It's this kind of parallel arrangement. Yeah, so that's his [unfinished phrase].

**10:39 | Rajarshi Chatterjee (Raj)**

Yeah.

**10:39 | Zhentong Ye**

Yeah, from this side. So, for any technical issues, we may only discuss your requirements, the client's requirements, to further build a demo or the product.

**10:59–11:10 | Zhentong Ye**

And for the outcome, the intellectual property, we don't need that. For us, it's just a course, a project, and an application, like some kind of internship, but not a real internship, just less than that: a small project. We can sign all the agreements or anything you need.

<a id="background"></a>

## 11:25 启动录音与项目背景

**11:25 | Rajarshi Chatterjee (Raj)**

So here's the background of this project. [Unclear fragment in transcript: “Submitted it.”] Kathy, is it okay if I start that conversation?

**11:31 | Catherine Wei (Kathy)**

Sure, sure.

**11:33 | Zhentong Ye**

Oh, yeah, we have the recording, right? Seeing some other participants or other team members may have [unfinished phrase]. Okay, great. Please.

**11:38 | Rajarshi Chatterjee (Raj)**

Sure, no problem. Do you have to hit the recording, or are you already recording it?

**11:52 | Catherine Wei (Kathy)**

Oh, I thought someone had recorded it. Let me—

**11:59 | Rajarshi Chatterjee (Raj)**

Yeah, I mean—

**12:00 | Catherine Wei (Kathy)**

[Unclear in transcript: “Sing for me, quoting.”]

**12:02 | Rajarshi Chatterjee (Raj)**

Yeah, okay. So—

**12:04 | Catherine Wei (Kathy)**

Okay, I just started it.

**12:06–12:26 | Rajarshi Chatterjee (Raj)**

So we'll figure out a way to share the transcript with you guys. That way you can share it with your teammates who are not here. Basically, the idea is this: we have a complex set of products that Zebra makes around software. We primarily make hardware—

**12:47–12:48 | Rajarshi Chatterjee (Raj)**

—but this particular project is around software. This software could be software that we pre-install on our hardware for everybody. There is software that people download from the Play Store. We are an Android house, so the Android Play Store. Or there could be software that is—

**13:06 | Rajarshi Chatterjee (Raj)**

—a complex set of cloud-based applications plus some application from the Play Store. All of that software, think about this as more like a technical manual, is published through this thing called TechDocs, which I shared the link to.

**13:24–13:26 | Rajarshi Chatterjee (Raj)**

Kathy's team is responsible for creating that TechDocs. Every time we release software, we collect the information from our engineering team and product management team, and then she creates this document. That's what we publish through TechDocs.

**13:48 | Rajarshi Chatterjee (Raj)**

Now, these documents cover a bunch of things: what the software does, feature functionality, how to configure it. Sometimes this documentation is about software APIs, so not really a product, but a bunch of APIs.

**13:52 | Rajarshi Chatterjee (Raj)**

They are highly technical in nature: how to write code, sample code, and whatnot.

**14:13 | Rajarshi Chatterjee (Raj)**

Then, aside from TechDocs, we also have developer.zebra.com, where you should register, where we also publish sample code. We have full applications, demo applications, and so on. What we are seeing—

<a id="problems"></a>

## 14:32 两类问题与期望交付物

**14:32–14:33 | Rajarshi Chatterjee (Raj)**

—is that one of the challenges, challenge number one: we know that we get calls from customers that are what we call out-of-scope calls, meaning a customer is asking us a question or reporting it as if it's a—

**14:52 | Rajarshi Chatterjee (Raj)**

—problem that ultimately we realize isn't right. It's something that we documented or something that we don't support. They're saying, “Hey, I tried to use this and it didn't work.” And we come back and say, “Well, no surprise there, because it's not even a feature,” right?

**15:13 | Rajarshi Chatterjee (Raj)**

So when we look at that list of questions coming in, they come in almost like a customer is raising a ticket, this defect ticket, with us. But then we come back to say it's out of scope. That means there is nothing to be done here. There's no code change needed, no documentation change needed.

**15:27–15:28 | Rajarshi Chatterjee (Raj)**

But the reality is, something must have happened here, right? Either the customer did not understand the document, or they are lazy. Who knows, right? They may not read the document. So we are now thinking, is there a way for us to ask customers, “Why don't you use...”

**15:50 | Rajarshi Chatterjee (Raj)**

We can create AI agents. Someday... Some of the AI agents we have, we'll continue to create. But many of the customers, if you're like me, what would I do? I have a subscription to OpenAI or a Claude license. So I will say, “Hey, Claude, go read that Zebra TechDocs, and can you answer me this question?”

**16:11 | Rajarshi Chatterjee (Raj)**

Our question is: is that happening? As in, does it work? Because if the customer did that and still didn't get the answer, maybe we have to rewrite our document in a certain way so that it does. We have this set of sample questions that we can share with you, and we'll say, “Why were these questions not [unfinished phrase]?”

**16:32 | Rajarshi Chatterjee (Raj)**

Why didn't the customer resolve it themselves? Why did they open a ticket with us? So that's your problem number one.

The second problem is similar. If you go to TechDocs, there is a forum. Kathy can give you the list of projects that my team runs, like StageNow and DataWedge and—

**16:51 | Rajarshi Chatterjee (Raj)**

—I can give, or she can give you the list. Against those products, there is a forum. You will go and see these forums: people ask questions, “How do I do this?” Sometimes we have experts in our team who might be able to answer them, but we don't have a dedicated team answering them, right?

**17:10 | Rajarshi Chatterjee (Raj)**

So we want to apply the same logic and say: given the knowledge that is publicly available through TechDocs and other documents, can you answer this question? Can an AI answer this question? If the answer is yes, then we can deploy that AI agent here to watch the forum and answer, and reduce the—

**17:18 | Rajarshi Chatterjee (Raj)**

—time customers wait. If you go and look at it, sometimes they ask a question, and I was looking at this: months go by—

**17:40–17:41 | Rajarshi Chatterjee (Raj)**

—nobody responded, because this is a forum. We expect other developers to respond, but we don't know if anybody is looking at it or spending the time. So if we build an AI agent that can go and say, “I'm going to answer for you,” is it a viable option for us? We want to see if an AI agent can successfully answer these questions.

**18:01–18:02 | Rajarshi Chatterjee (Raj)**

Now, of course, some of those answers are given by the expert, so that gives you a nice data set of a question and the right answer. You could probably write code that says: read the question, generate the answer using AI, and compare the answer, maybe using another AI, with the expert's answer, and see if it matched or not, or if it is the same or not.

**18:21 | Rajarshi Chatterjee (Raj)**

Those could be some of the experiments that we want you guys to do. Your deliverable to me would ideally be a paper of some sort, or a document like a presentation that says, “Here is what we found.” We found, maybe you'll say—

**18:43 | Rajarshi Chatterjee (Raj)**

—“You are missing the technical documentation that resulted in this question,” or, “Your technical documentation is good, but AI agents are not able to read it properly, so you have to restructure it.” Or you may say, “Well, all your things work perfectly. You just have to let your customers know, or maybe build an AI agent—”

**18:49 | Rajarshi Chatterjee (Raj)**

“—for them to interact with.” So that's what we want you to tell us: this is where we are. Makes sense?

<a id="sources-video"></a>

## 19:02 资料来源与视频加分方向

**19:02 | Run Hu**

I have a question. So our agent is totally based on TechDocs?

**19:04 | Rajarshi Chatterjee (Raj)**

Correct.

**19:07 | Run Hu**

Okay.

**19:27–19:28 | Rajarshi Chatterjee (Raj)**

Anything that is publicly available, from a reliable source, right? Because AI agents will hallucinate, and we don't want that. So it's basically a RAG model you have to build that will take TechDocs input. You can take anything from developer.zebra.com—

**19:42–19:47 | Rajarshi Chatterjee (Raj)**

—or Zebra's GitHub repository. All those are reliable sources that you could use in your RAG. And then your test is: can you answer the questions that people are asking, either in the forum or the calls that we receive? We'll give you those questions.

**19:49 | Zhentong Ye**

Yeah. And then for the video part, it should be...?

**20:14–20:15 | Rajarshi Chatterjee (Raj)**

Well, that's your bonus point. If you can look at TechDocs and say, “Look, most people ask about this question,” can you use generative AI to simplify the explanation? Nobody wants to read a document these days. So you could say—

**20:36 | Rajarshi Chatterjee (Raj)**

—taking the TechDocs knowledge, can we build a generative video that explains the concept so nobody has to read? Now, if you come back and say, “I just built an AI talking head that just reads TechDocs,” that's not interesting, right? Because anybody can do it. But if there are concepts of summarization, concepts that are more nuanced—

**20:57 | Rajarshi Chatterjee (Raj)**

—if you will, right? We didn't think much about it, but we know our stakeholders constantly tell us, “Hey, it's a complicated document and I don't have time to read it. How can I very quickly absorb some of the key concepts?” We want to see if AI can help with that too.

<a id="evaluation"></a>

## 21:21 确认评估优先级与实验思路

**21:21–21:22 | Zhentong Ye**

Oh, yeah. Let me check if we've understood the priority correctly. Our first deliverable is an evidence-based evaluation of whether AI can answer the simple support questions and forum questions using public documentation, where it fails—

**21:31 | Zhentong Ye**

—and what changes would help? A deployed assistant would be a possible next step, rather than the starting requirement. Is that right?

**21:54 | Rajarshi Chatterjee (Raj)**

Yeah. I'll be happy with your analysis of what we are missing and what we need to do. Probably you'll run out of time at that point. If you guys come back as an intern or something like that, maybe the next step would be, “Okay, now we have Gemini—”

**22:12–22:15 | Rajarshi Chatterjee (Raj)**

“—in our environment. We have some people using Claude, although we just use it for internal purposes. Now we can build an agent,” right? There are some agents that we already have. So I don't know where this whole thing will go. It depends on what you find, right?

**22:34 | Rajarshi Chatterjee (Raj)**

If your answer is, “Look, your TechDocs are not adequate for an AI agent to answer these complex questions,” that means we have to first rewrite our TechDocs, right? That's a very different path than where we otherwise could go.

**22:55 | Zhentong Ye**

Oh, yeah. Also, you mentioned that we need to do some experiments to test different kinds of [unclear in transcript: “AM models”]. The key point is still that we will have some samples, some data set. We will test whether customers or normal users—

**23:14 | Zhentong Ye**

—can use AI [unclear phrase; variants: “or salesman to chat with GPT” / “assessment, Chatterjee”], or anything else, to get a TechDocs document as an input, to check whether the user can solve the problem they meet by providing the evidence of the document. Yeah, this is one. I got it.

**23:30 | Rajarshi Chatterjee (Raj)**

Yeah.

**23:31 | Zhentong Ye**

Then we also need to check our forums: whether AI can use the public technical documents as evidence to support, to answer, to activate the forum.

**23:55–23:56 | Zhentong Ye**

Yeah, that's it. You mentioned that, for the bonus point, we can try to make the video. It would be related to some video-generation models to help further explain, to make the document easier to understand. Or, from my side, maybe some diagrams or other kinds of visualizations could be—

**23:57 | Rajarshi Chatterjee (Raj)**

Right, right. Yeah.

**23:58–23:59 | Zhentong Ye**

—more understandable. Yeah. [Trailing word in one copy: “AI.”]

**24:20 | Rajarshi Chatterjee (Raj)**

Yeah, because the theory is... We're trying to avoid these questions, right? Really, we don't want a customer to post a question in the forum and wait forever, or open a ticket with us, which costs us money and costs them time.

**24:39 | Rajarshi Chatterjee (Raj)**

We're trying to reduce that count by saying: either read the document, but use an AI to get a summary of what you're trying to answer, trying to get to. Or, if that is not the problem, or in addition to that, if you can generate simple video snippets—

**25:00 | Rajarshi Chatterjee (Raj)**

—from the document that say, “You don't have to read the document. You can watch five videos to get a basic gist.” For example, one of those videos would be what that product does. A lot of times I see customers complain, “Hey, I tried to do this and it doesn't do it.” So maybe they didn't understand what the product does.

**25:16–25:19 | Rajarshi Chatterjee (Raj)**

Because sometimes, reading a document and trying to figure out what it does, versus somebody explaining it to them, [the explanation] is probably better, right? With some fun in there, you know. So we could look at that aspect of video generation, if that makes sense.

**25:18 | Zhentong Ye**

Okay.

**25:38–25:39 | Zhentong Ye**

Yeah, just like that. I can imagine now, after we test it, we need to check whether AI can answer the real problems based on public sources. I mean—

**25:59 | Zhentong Ye**

—whether it's TechDocs, the developer [site], any other website, or our official GitHub. I need to understand that, and check whether AI can use them to solve the real problems our customers, our users, meet. If not, what's happening? Are our documents, the sources provided, not enough? What do we need to strengthen?

**26:18 | Zhentong Ye**

So, to make the findings actionable, could we distinguish the missing documentation from retrieval or [unclear in transcript: “recent failures” / “recently fails”]? For a failed question, we could test again with the relevant document [unclear in transcript: “messages”]—

**26:37–26:38 | Zhentong Ye**

—supplied directly. Would that distinction be useful to the teams? I can imagine some details of different kinds of experiments. That's great. Now we have some general ideas. Based on our meeting today, we need to propose and set up—

**26:50–26:54 | Zhentong Ye**

—a detailed plan of what we can do. Based on that, we can try to set up different kinds of experiments. It does need to be more detailed, and then try to find out which kinds of scenarios, the case tests, different kinds of cases. Yeah.

**26:57 | Rajarshi Chatterjee (Raj)**

Yeah.

**27:20 | Zhentong Ye**

Also, we may be thinking about authorizations, the things we need to use your data set. We may still meet some future problems after we take action to continue the project. For tools or anything, we may ask our professors for assistance.

**27:25 | Zhentong Ye**

But, on the Zebra side, for authorizations to the data set or any tools or tests, we may propose further requests.

**27:40 | Zhentong Ye**

So this is my basic understanding. For the other members, do you have any questions, or anything that is not clear?

<a id="examples"></a>

## 27:51 评估方式与论坛示例

**27:51 | Run Hu**

How do we evaluate our agent? Is there a professional to examine all the answers from our agent?

**27:56–28:18 | Catherine Wei (Kathy)**

Well, I think essentially there would be technical questions that we would process through it to determine how well the questions are being answered, how detailed the information presented back from the AI is—

**28:36–28:37 | Catherine Wei (Kathy)**

—and does it address the question properly? Does it respond with additional questions to get more in-depth information? Maybe something isn't clear, and some clarification is needed.

**29:00–29:03 | Catherine Wei (Kathy)**

So maybe follow-up questions might be required before reaching the final explanation or detail that would address the questions. I would imagine we would provide a small... We can start with a small sample set, or we can provide a larger sample set based on what we've already received from customers.

**29:16 | Catherine Wei (Kathy)**

And we also have the forums to use as a test bed. You can—

**29:44–29:46 | Catherine Wei (Kathy)**

—use some of these inquiries. As you see, here's the developer forum Raj was referring to. Essentially, if you go to the main page, from the menu you can navigate to Community and Forum.

**30:06 | Catherine Wei (Kathy)**

You would select the category depending on which product or category of products we'd like to drill down into. For example, we go into this product called DataWedge.

**30:24–30:25 | Catherine Wei (Kathy)**

These are all the questions posted, filtered for the DataWedge product. For example, if you pick one of these inquiries and have it processed through AI, see if AI is able to provide the information based on the TechDocs documentation—

**30:30 | Catherine Wei (Kathy)**

—and answer the inquiry. Would that be fair, Raj? Is that like...?

**30:59–31:00 | Rajarshi Chatterjee (Raj)**

Yeah, that's an example. Maybe some would be more complicated than others. This looks like a code question. I'm not sure how easy it is to answer that with the documentation we have. API documentation is all available through TechDocs, so maybe it is possible.

**31:13 | Rajarshi Chatterjee (Raj)**

Or there may be some questions that are not so much about code, but, “How do I configure this? How do I do this one thing?” So you guys can spend a little bit of time looking into it.

<a id="data-methods"></a>

## 31:37 实验设计、RAG 与数据获取

**31:37 | Zhentong Ye**

Oh, yeah, that's it. So far, we need to find out what Zebra needs to invest in next, because customers, our users, set up a ticket when they meet a problem. It has a cost, whether human-resources cost or any other cost.

**31:59 | Zhentong Ye**

And it also takes up the customers', the users', time. This is the first question. Another is that some of our forums may lack enough community supporters to answer existing questions. It affects the user experience, because the forum—

**32:17 | Zhentong Ye**

—has no one maintaining it. We need to try to use an agent to support them in solving the problem. Our goal is to find which part of Zebra we can improve, so that we can use the agent to automatically solve the user's question, and reduce the time—

**32:36 | Zhentong Ye**

—our customers wait [wording unclear in transcript]. We're trying to solve the real problem a customer provides, with the agent and documents, so we will test it. As I mentioned, our support team will receive some out-of-scope problems, and the—

**32:58 | Zhentong Ye**

—examples may include cases where the answer, the solution, may be included in the document. We need to check, but the customer or user may misunderstand it. This is a chance, and from our side we should test this. I got it. Then, for the agent builder, what should we do? I mean, for the agent part? We also mentioned RAG, I mean, we can—

**33:06 | Zhentong Ye**

—and for the RAG part—

**33:33 | Zhentong Ye**

—it comes to a more detailed and technical part now. For the experiment setup, for RAG, we should test our sample, the data set, the problems, and analyze why it fails, then try to provide [unclear in transcript: “every part” / “it doesn't mean”]. That means the AI tools, the agent: which kinds of agents or tools do we need to use—

**33:41–33:44 | Zhentong Ye**

—to select and use as a baseline, or anything? When it comes to the experiment, we need to control some variables and then test another.

**33:51–33:53 | Rajarshi Chatterjee (Raj)**

Yeah, I mean, I'm not saying you have to use RAG or whatever, right? That's up to you guys.

**33:56–34:32 | Zhentong Ye**

Okay. So, for our team, what we need to do next... Do we need to construct the experiment, and does our team or group also need to collect and build up this kind of data set for experimental purposes?

**34:51 | Rajarshi Chatterjee (Raj)**

Yeah. TechDocs are on a public forum. You don't need to log in to see them, so you should be able to get that relatively easily. They have HTML. The forums are behind a login that is open, so you should be able to create a login account and go.

**35:11 | Rajarshi Chatterjee (Raj)**

Obviously, you cannot easily scrape the forums. If that becomes a problem, let me know. I'll try to get the questions and answers from the forum published in a flat file or something like that, if that's helpful. And then, Kathy, let's reach out to—

**35:18 | Rajarshi Chatterjee (Raj)**

—[name unclear in transcript: “chavi” / “Chubby”] and get our out-of-scope SPR questions, or out-of-scope SPR database, and share it with the team.

**35:19 | Catherine Wei (Kathy)**

Okay.

<a id="cadence"></a>

## 35:31 沟通方式与每周投入边界

**35:31 | Rajarshi Chatterjee (Raj)**

Okay. Anything else, guys?

**35:54–35:55 | Zhentong Ye**

Oh, yeah. We may need some... We will give it a try and collect some more. During the action, as we make progress and try to do that setup, I think we will have some more questions in the future.

**36:05 | Rajarshi Chatterjee (Raj)**

Right.

**36:06 | Zhentong Ye**

So, for today, the final goal is clear. We need to [unclear in transcript: “pass this”] and check that. For the details, we are investigating them.

**36:17 | Zhentong Ye**

For external channels, how should we set things up if we have further problems or questions? I mean, set up a channel for instant communications.

**36:19 | Rajarshi Chatterjee (Raj)**

Yeah.

**36:30 | Zhentong Ye**

Oh, so it's a meeting. Okay.

**36:32–36:37 | Catherine Wei (Kathy)**

I think we should be able to communicate with this chat from this meeting. I believe once we end the call, everyone should be able to access it. I know that's usually how it is internally.

**36:50–36:53 | Zhentong Ye**

Oh, yeah. So our Teams meeting will automatically be set up as a team chat. Okay. I know it's not a temporary one. Okay.

**37:12–37:13 | Catherine Wei (Kathy)**

Yeah, I'm not sure, considering you guys are external. I'm not sure how Teams behaves, what the difference in behavior is between internal and external access with Teams. But let's connect after the call and see if you guys have access to the chat, and I can try to figure out a channel for us to communicate through.

**37:15 | Zhentong Ye**

I—

**37:30–37:31 | Rajarshi Chatterjee (Raj)**

Yeah, just making sure that we cannot commit to instantaneously responding to your questions. If I look at the [program name transcribed as “lead”; spelling unverified] requirements, we are required to commit—

**37:36 | Zhentong Ye**

Yeah, it can also be like that. Great.

**37:55 | Rajarshi Chatterjee (Raj)**

—to a once-a-week meeting with you. We'll try to answer your questions, even if they come as an email, but we all have... Kathy has a full-time job. We'll do our best to unblock you, but you also have to make some assumptions at times and move, unblock yourselves.

**38:09–38:13 | Zhentong Ye**

Okay, yeah, that's great. If the channel cannot be set up for external users, we have the main point of contact and coordinator. He will be responsible for email communication in the future, after the meeting. It can be like this.

**38:30 | Rajarshi Chatterjee (Raj)**

Right. But the point is, you guys need to be thoughtful about how much time you are demanding from us. If I look at the program specification, it doesn't say we need to be available to you instantly. That's not something we can commit to—

**38:35 | Zhentong Ye**

Oh, yeah.

**38:49–38:50 | Rajarshi Chatterjee (Raj)**

—because Kathy has a lot of work and I run a department, so I have very little time. But we want you to be successful. At least we want you to have great grades, good grades for your project. So we are there for you, but just be thoughtful that we all have full-time jobs.

**39:05–39:08 | Zhentong Ye**

Yeah, I understand. Never mind. The channel doesn't matter. We have the weekly meeting, and outside the meeting, [name unclear in transcript: “our version”] will be responsible for email communications. He will collect all the questions we have. Great.

**39:21–39:24 | Rajarshi Chatterjee (Raj)**

Yeah, the first few days, maybe you'll have more questions. As you're trying to figure out the scope, the project, the different documents, maybe you'll have more questions in the first few days. Once you get into a rhythm, I think you will be... Yeah.

<a id="next-steps"></a>

## 39:41 下一步计划与会议安排

**39:41–39:44 | Zhentong Ye**

Oh, yeah, okay. From my side, there are some concerns about the direction of our progress. Our effort may be slightly different from what our client wants. We want to make sure we can align what you want and what we're doing. That's great. I got it.

**39:57 | Rajarshi Chatterjee (Raj)**

Okay, all right. If there is nothing else, we can close this call and reconvene next week, unless you have questions. Then we will see what we need to do.

**40:11 | Zhentong Ye**

And then, if possible, could you list all the possible times? We may choose a time when everyone is free, because our members may not be able to come due to a course conflict. For next time, we can set up—

**40:14 | Rajarshi Chatterjee (Raj)**

Right, right. Sure.

**40:18 | Catherine Wei (Kathy)**

—some time slots when everyone's available... could provide. [Fragmentary wording in transcript.]

**40:27 | Rajarshi Chatterjee (Raj)**

Just make some recommendations or proposals to Kathy, and she can tell you which one works for her.

**40:28 | Catherine Wei (Kathy)**

Right.

**40:28 | Zhentong Ye**

Oh, sure.

**40:32 | Rajarshi Chatterjee (Raj)**

Yeah, all right. All right, yeah.

**40:51 | Zhentong Ye**

Okay. Our next deliverable will be some documentation: our plan, our thoughts, our proposal for detailed implementation, or the experiment, the tasks and failures, in more detail. We are trying to figure that out theoretically. After that, we will—

**41:02–41:06 | Zhentong Ye**

—contact our professors if anything is needed, the agent, AI, or anything to set up the experiment. We will ask him for help. For anything, say, [unclear in transcript: “authority agents”] on your Zebra side, we will also contact you.

**41:06–41:07 | Rajarshi Chatterjee (Raj)**

All right, sounds good, guys.

**41:06–41:08 | Catherine Wei (Kathy)**

Right, and there's [fragment continues at 41:29]—

<a id="scope"></a>

## 41:29 产品范围与数据边界

**41:29 | Catherine Wei (Kathy)**

—one thing I wanted to point out in terms of the data set. I think we'd want to focus on... TechDocs covers many different types of hardware. Other teams or individuals also contribute to TechDocs, and they are kind of outside our organization.

**41:41–41:43 | Catherine Wei (Kathy)**

So we want to focus on the mobile computers and tablets rather than barcode scanners, printers, and RFID readers. I don't think we need to focus on these. Correct me if I'm wrong, Raj. Yeah.

**41:53 | Rajarshi Chatterjee (Raj)**

No, that's exactly right, because we will not be able to see if the agent, or our AI, is doing a good job answering, because we have no idea about these other products in our team.

**42:12–42:13 | Catherine Wei (Kathy)**

Right. We essentially want to focus on mobile computers and tablets. If you click here, you'll be brought to three different categories. All of these would be included, would be part of our scope for this project. Once you click into each of these, it'll list all the different products for each category.

**42:13 | Zhentong Ye**

Okay.

**42:14 | Catherine Wei (Kathy)**

For example, here are the Administration and Design Tools, and the Productivity and Operations.

**42:32 | Catherine Wei (Kathy)**

So we'll keep these as the scope for this project.

**42:40 | Zhentong Ye**

Oh, yeah, this is the boundary. We got it, focusing on this. [Trailing fragment: “The.”]

<a id="samples"></a>

## 42:49 团队确认与样本数量讨论

**42:49 | Catherine Wei (Kathy)**

Did anyone have any other questions?

**42:52 | Zhentong Ye**

Yeah, let's ask our other members.

**43:19–43:20 | Zhentong Ye**

So, does everyone understand what's going on so far? We have our boundary. We may focus on this field, this category, and collect the information from the technical documents, then make it into an experimental data set that we can test further. Then try to find some criteria to analyze different kinds of results. Okay. [Unclear in transcript: “Grab me one second. Everyone's.”]

**43:40 | Zhentong Ye**

Okay. So, the remaining two, do you understand? [Names transcribed inconsistently: “Yishun and Hulu” / “Yixuan and Hulu.”]

**43:46 | Run Hu**

I do not have questions for now.

**43:50–43:51 | Zhentong Ye**

Okay, yeah.

**43:51 | Yuxuan Jin**

Mm.

**43:57 | Run Hu**

Yeah.

**44:15 | Zhentong Ye**

Yeah, that's it. We are focusing on the mobile computers and tablets, preparing a small initial question set and an evaluation plan, and consolidating any questions through [name unclear in transcript: “vision”; missing in the overlapping copy]. We will also send—

**44:21–44:24 | Zhentong Ye**

—a few more meeting times when all of our team members will be available. This is a to-do list. Yeah, we will do that.

**44:30–44:32 | Catherine Wei (Kathy)**

Yeah, so I'll owe you the out-of-scope questions. How large a sample set do you need?

**44:49–44:50 | Zhentong Ye**

How large a sample? From my side, personally, if you provide more information, I think we can manage things more, analyze it, and propose more—

**45:04–45:05 | Zhentong Ye**

—deliverable ways. So what do we have now? The existing ones you can provide, not only the proposal documents you're sharing on the screen, or the out-of-scope ones. So what do we have?

**45:12–45:15 | Zhentong Ye**

Or, I mean, finally, have we [unclear in transcript: “fix all of the out of out of the scope question yet or not”]?

**45:19 | Zhentong Ye**

Yeah, great.

**45:21–45:23 | Catherine Wei (Kathy)**

I'll have to see how many there are. I have to reach out to a colleague for that information, so I don't have them at hand.

**45:41–45:42 | Zhentong Ye**

Oh, yeah, great. From my side, the more data, the better. For my bachelor's degree, I'm learning mathematics and data science. So the data part, the data-set part, is always frustrating. We cannot collect the meaningful things. From my side, more data is [unclear in transcript: “enough”]. Is that...?

**45:49–45:52 | Catherine Wei (Kathy)**

Okay, so [unclear in transcript: “together” / “gather”], you know, what we have. I think that's the only action item from our side, unless there is anything else you need from us before next week's call?

**45:59 | Catherine Wei (Kathy)**

Really? Okay.

**46:05–46:09 | Zhentong Ye**

For now, I may not have any further questions, because we need some time to digest our meeting. We will have future email communications to detail [unclear in transcript: “the listed” / “this data”]. Anything else?

<a id="closing"></a>

## 46:18 工作时间与结束

**46:18 | Catherine Wei (Kathy)**

For our next meeting, if you guys could provide some time slots when everyone is available to join the call, I'll see when we can [unclear in transcript: “see them”].

**46:22–46:24 | Zhentong Ye**

Okay, great. May I know your working hours? From when to when?

**46:27–46:29 | Catherine Wei (Kathy)**

I generally work from eight to four, Eastern Time. Yeah.

**46:30 | Zhentong Ye**

Eight to four. Okay, Eastern Time, eight to four. Great. So I have no questions now.

**46:42 | Zhentong Ye**

Oh, yeah, great. Thanks. That's meaningful.

**46:43 | Catherine Wei (Kathy)**

Great. Thanks, Raj. Thanks, everyone.

**46:44–46:46 | Rajarshi Chatterjee (Raj)**

Guys, I have to drop. Thanks for the discussion. Great meeting you.

<a id="editorial-notes"></a>

## 附录：时间与编辑记录

### 时间和重叠处理

- 原始文本并非严格按时间排序，例如 19:07 被放在 19:27 后、22:34 被放在 22:55 后、23:57–23:59 被夹在 24:20 附近、26:57 被放在 27:20 后、31:13 被放在 31:37 后，以及 37:55、38:13、39:24、40:32、43:57、44:24、45:41 等片段的前后错位。本版按可用时间标签与重叠文本重新排列，没有推算新时间。
- 许多长块重复包含随后单独记录的句子。例如 18:21 的长块包含 18:43–18:49 的内容，20:36 包含 20:57，22:15 包含 22:34，25:59 包含 26:18–26:38，33:56 包含 34:32，34:51 包含 35:11–35:18，37:31 包含 37:55，45:15 包含 45:41，46:24 包含 46:30。为避免重复，本版将这些内容放在相应的较细时间标签下。
- 少量重复副本的时间差大于几秒。39:43 与 39:57 的 Raj 结束提议采用 39:57；41:39 与 41:53 的 Raj 范围确认采用 41:53，以对应后一个重叠副本及 Catherine 的范围说明。保留这些原始时间差，不声称已核实真实先后。
- 36:30/36:34 的简短回应合并放在 36:30；它与 36:32–36:37 的说明相邻且可能重叠。25:18、37:36、38:35 等插话保留各自时间，不把长时间范围误当成完全无打断的独白。
- 12:04 的两次 “I just started it” 合并为一次；本版保留此前关于是否正在录音的讨论。原文有 12:04 之前的文字，不足以证明正式会议录制早于这句确认。
- 只合并同一话语的重复转录或明显连续片段。不同时间再次讨论同一事项，例如多次确认项目目的、范围或每周沟通，仍保留。

### 明确术语与主要修正

- “tech docs / take docs / tech dogs / Ted Dogs / tick dogs / Tech Docs / Tagdoc”等在明确指向同一文档平台时统一为 **TechDocs**；“tech talk / TED Talk / cat talk”等在相关段落中也按上下文统一。泛指技术文档的地方仍使用 “technical documents/documentation”。
- “data Wedge / Data Wedge / data wedge”统一为 **DataWedge**；保留 **StageNow**、**Gemini**、**SPR**、**API**、**GitHub**、**Teams**、**Slack**。未擅自展开 SPR。
- 19:27–19:47、32:58–33:53 的 “rag / right model / rack / Raj”在明确讨论该方法时统一为 **RAG**。19 分钟处的 “you have to build” 与 33:51–33:53 的 “I'm not saying you have to use RAG”均保留。
- 19:27–19:28 的 “AI agents will house in it”按语境校为 **“AI agents will hallucinate”**。这是文字层面的高把握修正，未经过音频复听。
- 15:50 的 “cloud license”及 22:12–22:14 的 “clogged / Cloud”按同段明确提到的 Claude 统一为 **Claude**；“open AI”统一为 **OpenAI**。22 分钟处的品牌恢复仍是上下文判断，未独立核实当时使用情况。
- 31:37 的 “Libra”按整个会议的公司语境校为 **Zebra**；31:59 的 “user experiments”校为 **“user experience”**。26:50 的 “plane”以及 44:15 的 “evaluation plane”校为 **“plan”**。
- 开场点名中的 “Jen Tong”“Yuxiang chin”“Ron Ron who”分别按紧邻应答者及原始说话人标签规范为 **Zhentong、Yuxuan Jin、Run Hu**。这不用于推断其他位置提到但未确认的姓名。
- “course conflict”“course project”“available”“full-time jobs”等明显受上下文或较清楚重复副本支持的词语作轻度恢复；不保留纯粹的重复口吃和单词级机械重叠。
- 18:21 的 “echo topical documentation”采用 18:43 较清楚副本的 **“technical documentation”**。43:20 的 “words”在重复尾句中采用 43:19 同一句较清楚的 **“results”**。

### 保留的不确定处

- **01:12–03:33：** “it may come through”“Move”“I'll be waiting for anyone else”“wine, Yang”“course time counseling”“rasheem”“his original work”“mostly”等不能可靠复原；保留原词或标注。缺席成员姓名与不一致的 he/she 指代没有擅自统一。
- **04:54–07:15：** “this more in depth”“single”“Please Mayo check once this document”“yoshin/yzen/yushen”等存在缺词或姓名不明；没有据此确认协调人身份。团队 profile 与 Zebra proposal 的理解差异按原话保留。
- **08:06：** “We cannot connect”与紧接的 “There is nothing stopping us”存在矛盾。保留不确定处，没有改写为已获准或已建好的 Slack/Teams 渠道。
- **08:17：** “preparatory information”可能是识别错误；有可能指 “proprietary information”，但正文未替换成一项已确认的数据保密政策。
- **08:42、37:30：** 项目名只转录为 “lead”。没有把它扩写为已确认的正式计划名称。
- **10:13–10:35：** “you don't have to ... finishing”及 “your groups”的代词指向不明确；保留并标注，不替换成已确定的“我们”或“我们的组”。
- **09:33、11:25、12:00：** “crosswite”“Submitted it”“Sing for me, quoting”保留为不确定片段。
- **22:55–23:14：** “AM models”及关于 AI 工具的两种相互冲突转录保留。未擅自恢复为一个确定模型类别或完整工具清单。
- **26:18–26:38：** “recent failures/recently fails”可能与推理失败有关，但未在正文替换成确定的 “reasoning failures”；“document messages”也未擅自改成 “passages”。可以确定的是，Zhentong 提出了向失败问题直接提供相关文档再测试的想法；其提问之后没有明确的客户认可语句，不补写认可。
- **32:36–33:33：** 客户等待时间的残缺文字保留为不确定；“every part/it doesn't mean”未硬译成新实验步骤。
- **35:18：** 同事姓名在原文为 “chavi/Chubby”。未确定拼写，也未把它替换成研究中找到的其他人。
- **36:06、39:05–39:08、41:02–41:06：** “pass this”“our version”“authority agents”等保留或标注；不据此新增角色、授权或技术结论。
- **41:29–42:32：** 会中说有三个类别，但文字仅明确提到 Administration and Design Tools、Productivity and Operations，未补全第三个名称。排除范围保留为发言中的 “barcode scanners, printers, and RFID readers”；不把这句扩展成其他产品功能的一般禁用规则。
- **43:20–43:40、44:15：** “Grab me one second. Everyone's”“Yishun/Yixuan and Hulu”“vision”等保留不确定性，不据此确定姓名。
- **45:12–45:15：** 关于 “fix all of the ... out-of-scope question” 的句子不能可靠恢复；保留原始关键片段，不改写成已完成修复或确定交付范围。
- **45:41–46:18：** 保留数学与数据科学的学习背景；不推断学历已完成。“more data is enough”“together/gather”“the listed/this data”“see them”等仍标注不确定。

### 解释边界

- 09:18 是 Raj 对学习项目及不打算产品化的说明；10:59–11:10 是学生自己的知识产权与签署协议表态，本转录不将其视为已经签署的协议。
- 21:54 的实习表述是 “If ... maybe ...” 的假设，不是实习邀约。
- 18:01–18:02 的另一 AI 评判方式是可能的实验；25:00 的五个视频是例子；34:51–35:18 的论坛平面文件导出是遇到获取困难后的尝试性提议。
- 样本数量、完整数据集交付时间、Teams 外部访问结果与下次会议时间均未在本文中补成已确定事项。

### 文件校验

- 原始文件大小：70,246 bytes。
- 原始文件 SHA-256：`22f1a4a32e46c07b6f0ac4a032f03cd42bc7a261136c696079cde566a0830fc5`。
