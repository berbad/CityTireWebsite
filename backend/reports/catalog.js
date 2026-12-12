// The model selects an evidence-linked option; it cannot publish arbitrary claims.
const INTERPRETATIONS=['The available website data does not identify the cause of this change.','Website activity may vary for reasons that are not captured in these metrics.'];
const ABSTENTIONS=['The available figures do not support a useful new action.','The available activity is too limited to support a new recommendation.'];
const SUPPORT={call_hours:'current_after_hours',seasonal:'current_seasonal',directions:'current_directions',follow_up:'current_form',google_referral:'current_google',follow_through:'after_completion'};
const ACTIONS={
 call_hours:{title:'Review after-hours calls',steps:['Check that voicemail gives the next opening time.','Compare after-hours call taps next week.'],effort:'under_30_minutes'},
 seasonal:{title:'Prepare for seasonal service questions',steps:['Check available seasonal change slots.','Confirm the service page reflects current availability.'],effort:'under_30_minutes'},
 directions:{title:'Check the route to the shop',steps:['Open directions on a phone.','Check that the map pin matches the shop entrance.'],effort:'under_30_minutes'},
 follow_up:{title:'Review message follow-up',steps:['Check the shop inbox for unanswered questions.'],effort:'under_30_minutes'},
 google_referral:{title:'Review the Google landing page',steps:['Confirm the shop link opens the correct page on mobile.'],effort:'under_30_minutes'},
 follow_through:{title:'Review the last completed change',steps:['Compare page views around the change with other events that week.'],effort:'under_30_minutes'},
 contact_clarity:{title:'Check how visitors can contact the shop',steps:['Review the phone number and contact link on the public website.','Confirm that both are easy to find and work on a phone.'],effort:'under_30_minutes'},
 service_clarity:{title:'Review the service information',steps:['Read the public service descriptions on a phone.','Note any wording that could make the available services clearer.'],effort:'under_30_minutes'},
 local_information:{title:'Check the shop details',steps:['Compare the website address and opening hours with the current shop details.','Record any corrections that need the owner’s approval.'],effort:'under_30_minutes'},
 measurement_review:{title:'Check the traffic context',steps:['Compare the figures with any recent promotion you already know about.'],effort:'under_30_minutes'}
};
module.exports={INTERPRETATIONS,ABSTENTIONS,ACTIONS,SUPPORT};
