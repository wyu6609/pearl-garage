// Archived records only. The parent record holds the shop, amount and odometer.
export const details = {
  '2026-10-14': {
    summary: 'A service credit covered the full $65 routine visit.',
    work: [
      'Changed the oil and filter, rotated the tires and completed a 27-point inspection. Touchless service was included.',
      'Recommended an engine air filter. The owner declined replacement.',
      'The owner purchased a prepaid maintenance plan.',
    ],
    notes: [
      'The signed invoice shows 59,050 mi in and 59,051 mi out. The preliminary order reused an older reading.',
      'The plan lists a financing option. The number of future visits and payment terms are unspecified.',
    ],
    costLabel: 'Invoice total',
    breakdown: [
      ['Toyota 0W-16 oil (5 units)', '$23.00'],
      ['Oil filter', '$4.91'],
      ['Labor', '$37.09'],
      ['Service credit', '−$65.00'],
      ['Prepaid maintenance plan', '$325.00'],
      ['Tax', '$21.54'],
    ],
  },
  '2026-01-30': {
    summary: 'The shop estimated the cost of repairing the front bumper.',
    work: ['The proposed repairs included bodywork and paint.'],
    notes: [
      'The preliminary estimate includes tax and lists the odometer reading. No final invoice confirms the repair or payment.',
    ],
    costLabel: 'Estimated cost',
  },
  '2025-11-24': {
    summary: 'The final visit under the earlier prepaid plan covered parts.',
    work: [
      'Changed the oil and filter, rotated the tires and completed a multipoint inspection.',
      'The parts list includes Toyota 0W-16 oil, a filter, a drain gasket and cleaning solvent.',
    ],
    notes: [
      'The main invoice lists 53,014 mi. The checkout reading of 53,614 mi differs by 600 mi, with no explanation.',
      'The inspection checklist does not document any other fluid changes.',
    ],
    costLabel: 'Invoice total',
    breakdown: [
      ['Parts', '$54.98'],
      ['Prepaid discount', '−$54.98'],
      ['Labor', '$55.00'],
    ],
  },
  '2025-10-15': {
    summary: 'Hudson Toyota completed campaign 25TD01 under warranty.',
    work: [
      'Inspected the rear traction motor cable for corrosion.',
      'Installed a protective seal on the high-voltage underfloor wire connector under operation 25TD01R2.',
      'Completed a 27-point inspection, including the floor mats. Touchless service was included.',
    ],
    notes: [
      'The invoice lists a wiring protector (04004-0714A), wire repair kit (04004-7410R) and sealant (00295-00103-03).',
      'The invoice confirms the seal installation. It does not document replacement of the entire cable.',
    ],
    costLabel: 'Owner cost',
  },
  '2025-07-13': {
    summary: 'The shop quoted paintless dent removal.',
    work: ['The owner countered at $220. No record confirms acceptance or repair.'],
    notes: [
      'The owner recalled an earlier $150 dent repair in Delaware. The date and shop are unknown.',
    ],
    costLabel: 'Quoted price',
  },
  '2024-12-19': {
    summary: 'A post-service survey confirms this visit.',
    work: ['The available records do not itemize the work or show a mileage reading.'],
    notes: [
      'A cancellation applied to a duplicate appointment. The survey confirms the visit but gives no final amount.',
    ],
  },
  '2024-09-19': {
    summary: 'The card charge and timing suggest a tire installation.',
    work: [
      'A Sept 13 quote lists four Falken Wildpeak A/T Trail tires in size 225/60R18.',
      'A Sept 14 reservation at Mavis was for Sept 17. The Sept 19 charge was at Sports Car Tire.',
    ],
    notes: [
      'The owner recalls using an independent shop. The charge does not itemize mounting or balancing.',
      'The mileage estimates use two different assumptions. Service intervals suggest about 32,000 mi. A later invoice’s historical mileage field suggests about 38,600 mi.',
    ],
    costLabel: 'Card charge',
  },
  '2024-08-02': {
    summary: 'Toyota confirmed the visit in a post-service survey.',
    work: ['The survey did not list the work performed.'],
    notes: ['The survey contains no mileage or charges. No matching payment receipt was found.'],
  },
  '2024-03-14': {
    summary: 'Toyota confirmed a visit shortly after the plan purchase.',
    work: ['The post-service survey did not list the individual services.'],
    notes: [
      'The receipt forwarded March 14 was for the March 12 service plan. No separate payment is confirmed.',
      'A November 2025 invoice shows 31,668 mi as delivery mileage for this date. It may refer to plan registration. No direct service reading is available.',
    ],
  },
  '2024-03-12': {
    summary: 'The owner purchased two years of Toyota Service Care.',
    work: ['The plan included oil services and tire rotations.'],
    notes: ['This purchase is excluded from the service visit count.'],
    costLabel: 'Plan price',
  },
  '2024-01-02': {
    summary: 'The inspection recorded 28 passes and three cautions.',
    work: [
      'The pre-approved work included the 25,000-mile ToyotaCare goodwill service and an oil and filter change.',
      'The shop recommended replacing the streaking wipers ($60) and cabin air filter ($69.99).',
    ],
    notes: [
      'The 25,000-mile label identifies the service interval. No odometer reading was recorded.',
      'The inspection was complimentary. The approved amount does not confirm what was paid or which recommendations were completed.',
    ],
  },
  '2023-10-20': {
    summary: 'The dealer completed the 20,000-mile synthetic oil service and inspection.',
    work: [
      'All four original Dunlop tires measured 7/32 in of tread.',
      'Front and rear brake pads measured at least 8/32 in at every wheel.',
      'The rotation, tire pressure, coolant, battery, lights, parking brake and both air filters passed the checklist.',
    ],
    notes: ['The final service summary does not itemize the oil or filter.'],
    costLabel: 'Service total',
  },
  '2023-07-14': {
    summary: 'A separate visit on this date remains unconfirmed.',
    work: ['An appointment was scheduled for an oil and filter change.'],
    notes: [
      'An appointment was booked for July 14. The July 15 follow-up does not identify a second completed visit or confirm a payment.',
    ],
  },
  '2023-07-08': {
    summary: 'All 34 items passed the multipoint inspection.',
    work: [
      'The report lists a tire rotation for the 15,000-mile service. It does not list an oil change.',
      'Checks included tire tread and pressure, brakes, brake and transmission fluids, coolant, battery, filters, steering and suspension.',
    ],
    notes: [
      'The inspection was complimentary. The 15,000-mile label is the service interval. The service report lists an approved total, with no final payment receipt.',
    ],
  },
  '2023-04-25': {
    summary: 'Toyota confirmed the visit after a ToyotaCare request.',
    work: ['The completion notice did not specify an oil change, rotation or replacement parts.'],
    notes: ['The follow-up confirms a visit but lists neither a payment nor an odometer reading.'],
  },
  '2023-01-27': {
    summary: 'A Toyota survey confirms the first documented service visit.',
    work: ['The appointment record did not list individual services.'],
    notes: ['The survey shows no mileage, amount paid or service interval.'],
  },
  '2022-09-20': {
    summary: 'The original bill of sale lists a new vehicle with zero miles.',
    work: ['Pearl white 2022 Toyota RAV4 Hybrid SE AWD.'],
    notes: ['This is the bill of sale date. The exact handover date is unknown.'],
  },
}
